import { describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import { calculateDashboardMetrics } from '../src/domain/calculations';
import {
  convertQuotationToInvoice,
  planDocumentCancellation,
  planDocumentSubmission,
  planMarkAsPaid,
  planStockAdjustment,
  recalculateDocumentTotals,
} from '../src/domain/documentLifecycle';
import type { BusinessDocument } from '../src/types/solonexos';

describe('Document Lifecycle, 1-Click QT->INV & Oversell Guard', () => {
  it('excludes Quotations and Draft invoices from recognized revenue until Submitted', () => {
    const caseA = createCaseASeed();
    const qt: BusinessDocument = recalculateDocumentTotals({
      doc_id: 'QT-A2701-01',
      doc_type: 'QT',
      date: '2027-01-31',
      due_date: '2027-02-07',
      customer_id: 'CUST-A01',
      customer_name: 'บริษัท ขอนแก่น ฟู้ดเทค จำกัด',
      items: [
        {
          item_id: 'SRV-01',
          item_name: 'ออกแบบ Branding & Logo Package',
          qty: 1,
          unit_price: 15000,
          cost_price: 3000,
          line_total: 15000,
        },
      ],
      wht_rate: 0.03,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Draft',
      paid_date: '',
      stock_deducted: false,
    });

    // QT even when Submitted does NOT count toward revenue or ledger
    const qtPlan = planDocumentSubmission(
      qt,
      caseA.items,
      [],
      caseA.ledger.map((e) => e.entry_id),
    );
    expect(qtPlan.updatedDoc.status).toBe('Submitted');
    expect(qtPlan.ledgerEntry).toBeNull();
    expect(qtPlan.stockMoves).toHaveLength(0);

    const mAfterQt = calculateDashboardMetrics(
      [...caseA.documents, qtPlan.updatedDoc],
      caseA.ledger,
      'service',
      '2027-01-31',
    );
    expect(mAfterQt.recognizedRevenue).toBe(118500);

    // 1-Click QT -> INV creates Draft INV, then Submit recognizes revenue & creates ledger
    const draftInv = convertQuotationToInvoice(
      qtPlan.updatedDoc,
      'INV-A2701-13',
      '2027-01-31',
    );
    expect(draftInv.doc_type).toBe('INV');
    expect(draftInv.status).toBe('Draft');
    expect(draftInv.gross_amount).toBe(15000);
    expect(draftInv.wht_amount).toBe(450);
    expect(draftInv.net_receivable).toBe(14550);

    const invPlan = planDocumentSubmission(
      draftInv,
      caseA.items,
      [],
      caseA.ledger.map((e) => e.entry_id),
    );
    expect(invPlan.updatedDoc.status).toBe('Submitted');
    expect(invPlan.ledgerEntry?.amount).toBe(15000);

    const mAfterInv = calculateDashboardMetrics(
      [...caseA.documents, invPlan.updatedDoc],
      [...caseA.ledger, invPlan.ledgerEntry!],
      'service',
      '2027-01-31',
    );
    expect(mAfterInv.recognizedRevenue).toBe(133500);

    // Mark Paid transitions Submitted INV and its Ledger to Paid
    const paidPlan = planMarkAsPaid(
      invPlan.updatedDoc,
      [...caseA.ledger, invPlan.ledgerEntry!],
      '2027-02-01',
    );
    expect(paidPlan.updatedDoc.status).toBe('Paid');
    expect(paidPlan.updatedLedgerEntries[0].status).toBe('Paid');
  });

  it('prevents overselling in Retail mode with atomic multi-line SKU aggregation', () => {
    const caseB = createCaseBSeed();
    // SKU-04 has current_stock = 18; split 10 + 10 = 20 across two lines -> MUST reject
    const oversellDoc = recalculateDocumentTotals({
      doc_id: 'ORD-B2701-99',
      doc_type: 'INV',
      date: '2027-01-31',
      due_date: '2027-01-31',
      customer_id: 'CUST-B03',
      customer_name: 'ลูกค้าปลีก LINE OA (@isancraft)',
      items: [
        { item_id: 'SKU-04', item_name: 'เมล็ดกาแฟคั่วกลาง', qty: 10, unit_price: 290, cost_price: 145, line_total: 2900 },
        { item_id: 'SKU-04', item_name: 'เมล็ดกาแฟคั่วกลาง (เพิ่ม)', qty: 10, unit_price: 290, cost_price: 145, line_total: 2900 },
      ],
      wht_rate: 0,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Draft',
      paid_date: '',
      stock_deducted: false,
    });

    expect(() =>
      planDocumentSubmission(
        oversellDoc,
        caseB.items,
        caseB.stockLedger.map((m) => m.move_id),
        caseB.ledger.map((l) => l.entry_id),
      ),
    ).toThrow(/สต็อกไม่พอ/);

    // Valid qty (5 units of SKU-04, leaving 13) succeeds and supports cancel restock
    const validDoc = recalculateDocumentTotals({
      ...oversellDoc,
      items: [
        { item_id: 'SKU-04', item_name: 'เมล็ดกาแฟคั่วกลาง', qty: 5, unit_price: 290, cost_price: 145, line_total: 1450 },
      ],
    });
    const subPlan = planDocumentSubmission(
      validDoc,
      caseB.items,
      caseB.stockLedger.map((m) => m.move_id),
      caseB.ledger.map((l) => l.entry_id),
    );
    expect(subPlan.updatedItems[0].current_stock).toBe(13);
    expect(subPlan.stockMoves[0].direction).toBe('OUT');
    expect(subPlan.stockMoves[0].qty_change).toBe(-5);

    const cancelPlan = planDocumentCancellation(
      subPlan.updatedDoc,
      caseB.items.map((it) => (it.item_id === 'SKU-04' ? subPlan.updatedItems[0] : it)),
      [...caseB.ledger, subPlan.ledgerEntry!],
      [...caseB.stockLedger.map((m) => m.move_id), ...subPlan.stockMoves.map((m) => m.move_id)],
      '2027-02-01',
    );
    expect(cancelPlan.updatedDoc.status).toBe('Cancelled');
    expect(cancelPlan.restoredItems[0].current_stock).toBe(18);
    expect(cancelPlan.compensatingStockMoves[0].direction).toBe('IN');
    expect(cancelPlan.compensatingStockMoves[0].qty_change).toBe(5);
  });

  it('supports manual IN/OUT stock adjustment and blocks negative stock', () => {
    const caseB = createCaseBSeed();
    const sku02 = caseB.items.find((i) => i.item_id === 'SKU-02')!;
    const adjIn = planStockAdjustment(sku02, 'IN', 50, '2027-01-31', [], 'เติมสต็อกล็อตใหม่');
    expect(adjIn.updatedItem.current_stock).toBe(80);
    expect(adjIn.stockMove.direction).toBe('IN');

    expect(() =>
      planStockAdjustment(sku02, 'OUT', 999, '2027-01-31', [], 'ตัดเกิน'),
    ).toThrow(/สต็อกไม่พอ/);
  });
});
