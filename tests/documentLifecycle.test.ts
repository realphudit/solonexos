import { describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import { calculateDashboardMetrics } from '../src/domain/calculations';
import {
  assertSafeDocId,
  convertQuotationToInvoice,
  mergeImportedItems,
  planDocumentCancellation,
  planDocumentSubmission,
  planMarkAsPaid,
  planStockAdjustment,
  recalculateDocumentTotals,
  stripUndefined,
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

  it('rejects deleted items on submit, unsafe document IDs, and strips undefined [B1][B6][H1]', () => {
    expect(() => assertSafeDocId('INV/2570/01', 'เลขที่เอกสาร')).toThrow(/ไม่ถูกต้อง/);
    expect(() => assertSafeDocId('..', 'เลขที่เอกสาร')).toThrow(/ไม่ถูกต้อง/);
    expect(assertSafeDocId(' INV-01 ', 'เลขที่เอกสาร')).toBe('INV-01');

    const cleaned = stripUndefined({
      doc_id: 'INV-01',
      source_qt_id: undefined,
      nested: [{ a: 1, b: undefined }],
    });
    expect('source_qt_id' in cleaned).toBe(false);
    expect('b' in cleaned.nested[0]).toBe(false);

    const caseB = createCaseBSeed();
    const deletedSkuDoc = recalculateDocumentTotals({
      doc_id: 'ORD-B-MISSING',
      doc_type: 'INV',
      date: '2027-01-31',
      due_date: '2027-01-31',
      customer_id: 'CUST-B01',
      customer_name: 'TikTok',
      items: [{ item_id: 'SKU-DELETED', item_name: 'Deleted Product', qty: 2, unit_price: 100, cost_price: 50, line_total: 200 }],
      wht_rate: 0,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Draft',
      paid_date: '',
      stock_deducted: false,
    });
    expect(() =>
      planDocumentSubmission(deletedSkuDoc, caseB.items, [], []),
    ).toThrow(/ไม่พบรหัสสินค้า\/บริการ SKU-DELETED/);

    // Verify mergeImportedItems keeps existing current_stock intact [B3]
    const updatedFromCsv = mergeImportedItems(caseB.items, [
      {
        ...caseB.items[1], // SKU-02: current_stock=30, opening_stock=140
        selling_price: 165,
        opening_stock: 999,
        current_stock: 999,
      },
    ]);
    const sku02After = updatedFromCsv.mergedAll.find((i) => i.item_id === 'SKU-02')!;
    expect(sku02After.selling_price).toBe(165);
    expect(sku02After.current_stock).toBe(30);
    expect(sku02After.opening_stock).toBe(140);
  });
});
