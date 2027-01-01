import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import { calculateDashboardMetrics } from '../src/domain/calculations';
import {
  assertSafeDocId,
  convertQuotationToInvoice,
  getDocumentPaymentProgress,
  mergeImportedItems,
  planCashSale,
  planCreditNote,
  planDocumentCancellation,
  planDocumentSubmission,
  planMarkAsPaid,
  planRecordPayment,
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

  it('supports deposit / partial payments and maintains exact AR + Cash ledger invariant', () => {
    const caseA = createCaseASeed();
    const inv05 = caseA.documents.find((d) => d.doc_id === 'INV-A2701-05')!;
    const half = Math.round(inv05.gross_amount / 2);

    // 1st installment: 50% deposit
    const plan1 = planRecordPayment(
      inv05,
      caseA.ledger,
      caseA.ledger.map((e) => e.entry_id),
      {
        amountGross: half,
        date: '2027-01-31',
        method: 'PromptPay QR',
        note: 'มัดจำ 50%',
      },
    );
    expect(plan1.updatedDoc.status).toBe('Partial');
    expect(plan1.updatedDoc.paid_date).toBe('');
    expect(plan1.updatedDoc.payments).toHaveLength(1);
    const prog1 = getDocumentPaymentProgress(plan1.updatedDoc);
    expect(prog1.paidGross).toBe(half);
    expect(prog1.remainingGross).toBe(inv05.gross_amount - half);

    const ledgerAfter1 = [
      ...caseA.ledger.map(
        (e) =>
          plan1.updatedLedgerEntries.find((u) => u.entry_id === e.entry_id) ?? e,
      ),
      ...plan1.newLedgerEntries,
    ];
    const inv05LedgerSum1 = ledgerAfter1
      .filter((e) => e.type === 'INCOME' && e.doc_ref === inv05.doc_id)
      .reduce((s, e) => s + e.amount, 0);
    expect(inv05LedgerSum1).toBe(inv05.gross_amount);

    // 2nd installment: remaining balance -> Paid
    const plan2 = planRecordPayment(
      plan1.updatedDoc,
      ledgerAfter1,
      ledgerAfter1.map((e) => e.entry_id),
      {
        amountGross: prog1.remainingGross,
        date: '2027-02-02',
        method: 'โอนเงิน',
      },
    );
    expect(plan2.updatedDoc.status).toBe('Paid');
    expect(plan2.updatedDoc.paid_date).toBe('2027-02-02');
    expect(plan2.updatedDoc.payments).toHaveLength(2);
    expect(getDocumentPaymentProgress(plan2.updatedDoc).remainingGross).toBe(0);

    const ledgerAfter2 = [
      ...ledgerAfter1.map(
        (e) =>
          plan2.updatedLedgerEntries.find((u) => u.entry_id === e.entry_id) ?? e,
      ),
      ...plan2.newLedgerEntries,
    ];
    const inv05Entries2 = ledgerAfter2.filter(
      (e) => e.type === 'INCOME' && e.doc_ref === inv05.doc_id,
    );
    expect(inv05Entries2.every((e) => e.status === 'Paid')).toBe(true);
    expect(inv05Entries2.reduce((s, e) => s + e.amount, 0)).toBe(
      inv05.gross_amount,
    );
  });

  it('issues Credit Note (CN) with optional Product stock restock and blocks invalid targets', () => {
    const caseB = createCaseBSeed();
    const ord05 = caseB.documents.find((d) => d.doc_id === 'ORD-B2701-05')!;
    const stockBefore = new Map(
      caseB.items.map((it) => [it.item_id, it.current_stock]),
    );

    const cnPlan = planCreditNote(
      ord05,
      caseB.items,
      caseB.documents.map((d) => d.doc_id),
      caseB.stockLedger.map((m) => m.move_id),
      caseB.ledger.map((e) => e.entry_id),
      {
        date: '2027-01-31',
        amountGross: ord05.gross_amount,
        reason: 'ลูกค้าคืนสินค้าครบออเดอร์',
        restockItems: true,
      },
    );

    expect(cnPlan.creditNoteDoc.doc_type).toBe('CN');
    expect(cnPlan.creditNoteDoc.doc_id.startsWith('CN-')).toBe(true);
    expect(cnPlan.creditNoteDoc.source_inv_id).toBe('ORD-B2701-05');
    expect(cnPlan.creditNoteDoc.status).toBe('Submitted');
    expect(cnPlan.creditNoteDoc.stock_deducted).toBe(false);
    expect(cnPlan.stockMoves.length).toBeGreaterThan(0);
    expect(cnPlan.stockMoves.every((m) => m.direction === 'IN')).toBe(true);
    expect(cnPlan.ledgerEntry.doc_ref).toBe(cnPlan.creditNoteDoc.doc_id);
    expect(cnPlan.ledgerEntry.type).toBe('EXPENSE');

    for (const restored of cnPlan.restoredItems) {
      const expectedIncrease = ord05.items
        .filter((l) => l.item_id === restored.item_id)
        .reduce((s, l) => s + l.qty, 0);
      expect(restored.current_stock).toBe(
        stockBefore.get(restored.item_id)! + expectedIncrease,
      );
    }

    // Over-amount or Draft invoice must be rejected
    const draftDoc = { ...ord05, status: 'Draft' as const };
    expect(() =>
      planCreditNote(draftDoc, caseB.items, [], [], [], {
        date: '2027-01-31',
        amountGross: 100,
        reason: 'test',
        restockItems: false,
      }),
    ).toThrow(/ไม่สามารถออกใบลดหนี้/);

    expect(() =>
      planCreditNote(ord05, caseB.items, [], [], [], {
        date: '2027-01-31',
        amountGross: ord05.gross_amount + 500,
        reason: 'over',
        restockItems: false,
      }),
    ).toThrow(/ยอดใบลดหนี้/);
  });

  it('supports 1-click Cash Sale (planCashSale) atomically with Oversell Guard and preserves internal_notes only off PDF', () => {
    const caseB = createCaseBSeed();
    const sku04Before = caseB.items.find((i) => i.item_id === 'SKU-04')!;

    const qtDoc: BusinessDocument = recalculateDocumentTotals({
      doc_id: 'QT-B2701-90',
      doc_type: 'QT',
      date: '2027-01-31',
      due_date: '2027-02-07',
      customer_id: 'CUST-B03',
      customer_name: 'ลูกค้าปลีก LINE OA (@isancraft)',
      items: [
        {
          item_id: 'SKU-04',
          item_name: sku04Before.name,
          qty: 3,
          unit_price: sku04Before.selling_price,
          cost_price: sku04Before.cost_price,
          line_total: sku04Before.selling_price * 3,
        },
      ],
      wht_rate: 0,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Submitted',
      paid_date: '',
      stock_deducted: false,
      notes: 'ส่งด่วน',
      internal_notes: 'ต้นทุนแพ็กพิเศษ 25 บาท ห้ามพิมพ์ให้ลูกค้า',
    });

    const convertedDraftInv = convertQuotationToInvoice(
      qtDoc,
      'ORD-B2701-90',
      '2027-01-31',
    );
    expect(convertedDraftInv.internal_notes).toBe(
      'ต้นทุนแพ็กพิเศษ 25 บาท ห้ามพิมพ์ให้ลูกค้า',
    );

    const cashPlan = planCashSale(
      convertedDraftInv,
      caseB.items,
      caseB.stockLedger.map((m) => m.move_id),
      caseB.ledger.map((l) => l.entry_id),
      {
        date: '2027-01-31',
        method: 'เงินสด',
        note: 'หน้าร้าน',
      },
    );

    expect(cashPlan.updatedDoc.status).toBe('Paid');
    expect(cashPlan.updatedDoc.paid_date).toBe('2027-01-31');
    expect(cashPlan.updatedDoc.stock_deducted).toBe(true);
    expect(cashPlan.updatedDoc.internal_notes).toBe(
      'ต้นทุนแพ็กพิเศษ 25 บาท ห้ามพิมพ์ให้ลูกค้า',
    );
    expect(cashPlan.updatedDoc.payments).toHaveLength(1);
    expect(cashPlan.updatedDoc.payments![0].method).toBe('เงินสด');
    expect(getDocumentPaymentProgress(cashPlan.updatedDoc).remainingGross).toBe(0);

    expect(cashPlan.updatedItems[0].current_stock).toBe(
      sku04Before.current_stock - 3,
    );
    expect(cashPlan.stockMoves).toHaveLength(1);
    expect(cashPlan.stockMoves[0].direction).toBe('OUT');
    expect(cashPlan.stockMoves[0].qty_change).toBe(-3);
    expect(cashPlan.ledgerEntry.status).toBe('Paid');
    expect(cashPlan.ledgerEntry.amount).toBe(convertedDraftInv.gross_amount);

    // Oversell Guard must reject excessive cash sale
    const oversellDraft: BusinessDocument = recalculateDocumentTotals({
      ...convertedDraftInv,
      items: [
        {
          ...convertedDraftInv.items[0],
          qty: sku04Before.current_stock + 10,
          line_total:
            sku04Before.selling_price * (sku04Before.current_stock + 10),
        },
      ],
    });
    expect(() =>
      planCashSale(oversellDraft, caseB.items, [], [], {
        date: '2027-01-31',
        method: 'เงินสด',
      }),
    ).toThrow(/สต็อกไม่พอ/);

    // Reject QT directly passed to planCashSale
    expect(() =>
      planCashSale({ ...qtDoc, status: 'Draft' }, caseB.items, [], [], {
        date: '2027-01-31',
        method: 'เงินสด',
      }),
    ).toThrow(/เฉพาะใบแจ้งหนี้\/ออเดอร์/);

    // Regression guard: PrintDocumentView must NEVER render internal_notes
    const printViewSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/documents/PrintDocumentView.tsx'),
      'utf8',
    );
    expect(printViewSource).not.toContain('internal_notes');
  });

  it('computes inline discount (amount & percent with clamping) and VAT 7% inclusive/exclusive modes accurately', () => {
    const baseItems = [
      {
        item_id: 'SRV-01',
        item_name: 'วางระบบ ERP',
        qty: 1,
        unit_price: 10700,
        cost_price: 0,
        line_total: 10700,
      },
    ];

    // 1. VAT 7% Included (10,700 -> 10,000 pre-VAT + 700 VAT, WHT 3% = 300, Net = 10,400)
    const vatIncDoc = recalculateDocumentTotals({
      doc_id: 'INV-INC-01',
      doc_type: 'INV',
      date: '2027-02-10',
      due_date: '2027-02-17',
      customer_id: 'CUST-A01',
      customer_name: 'ลูกค้าทดสอบ',
      items: baseItems,
      vat_rate: 0.07,
      vat_price_mode: 'included',
      wht_rate: 0.03,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Draft',
      paid_date: '',
      stock_deducted: false,
    });
    expect(vatIncDoc.gross_amount).toBe(10000);
    expect(vatIncDoc.vat_amount).toBe(700);
    expect(vatIncDoc.grand_total).toBe(10700);
    expect(vatIncDoc.wht_amount).toBe(300);
    expect(vatIncDoc.net_receivable).toBe(10400);
    expect(vatIncDoc.vat_price_mode).toBe('included');

    // 2. Non-divisible VAT Included (1,000 -> 934.58 + 65.42 = 1,000.00)
    const oddIncDoc = recalculateDocumentTotals({
      doc_id: 'INV-INC-02',
      doc_type: 'INV',
      date: '2027-02-10',
      due_date: '2027-02-17',
      customer_id: 'CUST-A01',
      customer_name: 'ลูกค้าทดสอบ',
      items: [
        {
          item_id: 'SRV-01',
          item_name: 'บริการด่วน',
          qty: 1,
          unit_price: 1000,
          cost_price: 0,
          line_total: 1000,
        },
      ],
      vat_rate: 0.07,
      vat_price_mode: 'included',
      wht_rate: 0,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Draft',
      paid_date: '',
      stock_deducted: false,
    });
    expect(oddIncDoc.gross_amount).toBe(934.58);
    expect(oddIncDoc.vat_amount).toBe(65.42);
    expect(oddIncDoc.grand_total).toBe(1000);
    expect(oddIncDoc.net_receivable).toBe(1000);

    // 3. Percentage discount + VAT Excluded + WHT
    const pctDiscDoc = recalculateDocumentTotals({
      doc_id: 'QT-DISC-01',
      doc_type: 'QT',
      date: '2027-02-10',
      due_date: '2027-02-17',
      customer_id: 'CUST-A01',
      customer_name: 'ลูกค้าทดสอบ',
      items: [
        {
          item_id: 'SRV-01',
          item_name: 'บริการรายเดือน',
          qty: 2,
          unit_price: 5000,
          cost_price: 0,
          line_total: 10000,
        },
      ],
      discount_type: 'percent',
      discount_value: 10,
      vat_rate: 0.07,
      vat_price_mode: 'excluded',
      wht_rate: 0.03,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Submitted',
      paid_date: '',
      stock_deducted: false,
    });
    expect(pctDiscDoc.subtotal_before_discount).toBe(10000);
    expect(pctDiscDoc.discount_amount).toBe(1000);
    expect(pctDiscDoc.gross_amount).toBe(9000);
    expect(pctDiscDoc.vat_amount).toBe(630);
    expect(pctDiscDoc.grand_total).toBe(9630);
    expect(pctDiscDoc.wht_amount).toBe(270);
    expect(pctDiscDoc.net_receivable).toBe(9360);

    // Convert QT -> INV preserves discount & vat_price_mode
    const convertedInv = convertQuotationToInvoice(
      pctDiscDoc,
      'INV-DISC-01',
      '2027-02-11',
    );
    expect(convertedInv.discount_type).toBe('percent');
    expect(convertedInv.discount_value).toBe(10);
    expect(convertedInv.discount_amount).toBe(1000);
    expect(convertedInv.vat_price_mode).toBe('excluded');
    expect(convertedInv.net_receivable).toBe(9360);

    // 4. Fixed amount discount clamping (> subtotal) and percentage clamping (> 100%)
    const clampedAmt = recalculateDocumentTotals({
      ...pctDiscDoc,
      discount_type: 'amount',
      discount_value: 999999,
      vat_rate: 0,
      wht_rate: 0,
    });
    expect(clampedAmt.discount_amount).toBe(10000);
    expect(clampedAmt.gross_amount).toBe(0);
    expect(clampedAmt.net_receivable).toBe(0);

    const clampedPct = recalculateDocumentTotals({
      ...pctDiscDoc,
      discount_type: 'percent',
      discount_value: 150,
      vat_rate: 0,
      wht_rate: 0,
    });
    expect(clampedPct.discount_value).toBe(100);
    expect(clampedPct.discount_amount).toBe(10000);
    expect(clampedPct.gross_amount).toBe(0);
  });

  it('links stock intake (IN) with purchase expense & Input VAT ledger entry via planStockAdjustment', () => {
    const caseB = createCaseBSeed();
    const sku02 = caseB.items.find((i) => i.item_id === 'SKU-02')!;

    const adjPlan = planStockAdjustment(
      sku02,
      'IN',
      40,
      '2027-02-12',
      caseB.stockLedger.map((m) => m.move_id),
      'รับล็อตใหม่จากโรงงาน',
      caseB.ledger.map((l) => l.entry_id),
      {
        amount: 3000,
        vatAmount: 210,
        taxInvoiceNo: 'TIV-2027-099',
        vendorName: 'โรงงานขอนแก่นซัพพลาย จำกัด',
        vendorTaxId: '0405560000123',
      },
    );

    expect(adjPlan.updatedItem.current_stock).toBe(sku02.current_stock + 40);
    expect(adjPlan.stockMove.direction).toBe('IN');
    expect(adjPlan.ledgerEntry).toBeDefined();
    expect(adjPlan.ledgerEntry?.entry_id.startsWith('LED-STK-')).toBe(true);
    expect(adjPlan.ledgerEntry?.type).toBe('EXPENSE');
    expect(adjPlan.ledgerEntry?.category).toBe('ซื้อสินค้าเข้าคลัง (Stock Purchase)');
    expect(adjPlan.ledgerEntry?.amount).toBe(3000);
    expect(adjPlan.ledgerEntry?.vat_amount).toBe(210);
    expect(adjPlan.ledgerEntry?.tax_invoice_no).toBe('TIV-2027-099');
    expect(adjPlan.ledgerEntry?.vendor_name).toBe('โรงงานขอนแก่นซัพพลาย จำกัด');

    expect(() =>
      planStockAdjustment(
        sku02,
        'IN',
        10,
        '2027-02-12',
        [],
        'test invalid amount',
        [],
        { amount: 0 },
      ),
    ).toThrow(/ยอดซื้อสินค้าเข้าคลังต้องมากกว่า 0/);
  });
});
