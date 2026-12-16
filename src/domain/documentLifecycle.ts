import type {
  BusinessDocument,
  DocumentLineItem,
  Item,
  LedgerEntry,
  PaymentRecord,
  StockDirection,
  StockLedgerEntry,
} from '../types/solonexos';
import { getDocumentPaymentProgress, round2 } from './calculations';

export { getDocumentPaymentProgress };

/**
 * Validates that a Firestore document ID contains no path separators or traversal segments.
 */
export function assertSafeDocId(id: string, label = 'รหัสเอกสาร'): string {
  const trimmed = (id ?? '').trim();
  if (
    !trimmed ||
    trimmed === '.' ||
    trimmed === '..' ||
    /[\\/]/.test(trimmed)
  ) {
    throw new Error(
      `${label} "${id}" ไม่ถูกต้อง (ห้ามเว้นว่าง, จุดเดี่ยว, หรือมีเครื่องหมาย / \\)`,
    );
  }
  return trimmed;
}

/**
 * Deeply removes `undefined` fields so payloads are safe for Cloud Firestore
 * (which rejects `undefined` property values unless explicitly stripped).
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefined(val);
      }
    }
    return out as T;
  }
  return value;
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function generateNextId(prefix: string, existingIds: string[]): string {
  let maxSeq = 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}(\\d+)$`);
  for (const id of existingIds) {
    const match = pattern.exec(id);
    if (match) {
      const seq = Number.parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(2, '0')}`;
}

export function recalculateDocumentTotals(
  doc: Omit<
    BusinessDocument,
    'gross_amount' | 'wht_amount' | 'net_receivable'
  >,
): BusinessDocument {
  const normalizedItems: DocumentLineItem[] = doc.items.map((line) => {
    const qty = Math.max(0, Number(line.qty) || 0);
    const unitPrice = Math.max(0, Number(line.unit_price) || 0);
    const costPrice = Math.max(0, Number(line.cost_price) || 0);
    return {
      ...line,
      qty,
      unit_price: unitPrice,
      cost_price: costPrice,
      line_total: round2(qty * unitPrice),
    };
  });

  const linesSubtotal = round2(
    normalizedItems.reduce((sum, l) => sum + l.line_total, 0),
  );
  const discountType = doc.discount_type === 'percent' ? 'percent' : 'amount';
  const rawDiscountVal = Math.max(0, Number(doc.discount_value) || 0);
  const clampedDiscountVal =
    discountType === 'percent'
      ? Math.min(100, rawDiscountVal)
      : round2(Math.min(linesSubtotal, rawDiscountVal));
  const discountAmount =
    discountType === 'percent'
      ? round2(linesSubtotal * (clampedDiscountVal / 100))
      : clampedDiscountVal;
  const afterDiscount = round2(Math.max(0, linesSubtotal - discountAmount));

  const vatRate = Math.min(1, Math.max(0, Number(doc.vat_rate) || 0));
  const vatPriceMode =
    doc.vat_price_mode === 'included' ? 'included' : 'excluded';

  let grossAmount: number;
  let vatAmount: number;
  let grandTotal: number;
  if (vatRate > 0 && vatPriceMode === 'included') {
    grandTotal = afterDiscount;
    grossAmount = round2(grandTotal / (1 + vatRate));
    vatAmount = round2(grandTotal - grossAmount);
  } else if (vatRate > 0) {
    grossAmount = afterDiscount;
    vatAmount = round2(grossAmount * vatRate);
    grandTotal = round2(grossAmount + vatAmount);
  } else {
    grossAmount = afterDiscount;
    vatAmount = 0;
    grandTotal = afterDiscount;
  }

  const whtRate = Math.min(1, Math.max(0, Number(doc.wht_rate) || 0));
  const whtAmount = round2(grossAmount * whtRate);
  const netReceivable = round2(grandTotal - whtAmount);

  return stripUndefined({
    ...doc,
    items: normalizedItems,
    subtotal_before_discount: discountAmount > 0 ? linesSubtotal : undefined,
    discount_type: discountAmount > 0 ? discountType : undefined,
    discount_value: discountAmount > 0 ? clampedDiscountVal : undefined,
    discount_amount: discountAmount > 0 ? discountAmount : undefined,
    gross_amount: grossAmount,
    vat_rate: vatRate > 0 ? vatRate : undefined,
    vat_price_mode: vatRate > 0 ? vatPriceMode : undefined,
    vat_amount: vatRate > 0 ? vatAmount : undefined,
    grand_total: vatRate > 0 ? grandTotal : undefined,
    wht_rate: whtRate,
    wht_amount: whtAmount,
    net_receivable: netReceivable,
    gp_fee: Math.max(0, round2(Number(doc.gp_fee) || 0)),
    shipping_cost: Math.max(0, round2(Number(doc.shipping_cost) || 0)),
    ad_spend: Math.max(0, round2(Number(doc.ad_spend) || 0)),
  });
}

export function convertQuotationToInvoice(
  qt: BusinessDocument,
  nextInvId: string,
  issueDate: string,
  paymentTermDays = 7,
): BusinessDocument {
  if (qt.doc_type !== 'QT') {
    throw new Error(`เอกสาร ${qt.doc_id} ไม่ใช่ใบเสนอราคา (QT)`);
  }
  if (qt.status === 'Cancelled') {
    throw new Error(`ไม่สามารถแปลงใบเสนอราคา ${qt.doc_id} ที่ถูกยกเลิกแล้วได้`);
  }

  return recalculateDocumentTotals({
    doc_id: assertSafeDocId(nextInvId, 'เลขที่เอกสาร'),
    doc_type: 'INV',
    date: issueDate,
    due_date: addDaysYmd(issueDate, paymentTermDays),
    customer_id: qt.customer_id,
    customer_name: qt.customer_name,
    items: qt.items.map((line) => ({ ...line })),
    discount_type: qt.discount_type,
    discount_value: qt.discount_value,
    vat_rate: qt.vat_rate,
    vat_price_mode: qt.vat_price_mode,
    wht_rate: qt.wht_rate,
    gp_fee: qt.gp_fee,
    shipping_cost: qt.shipping_cost,
    ad_spend: qt.ad_spend,
    status: 'Draft',
    paid_date: '',
    stock_deducted: false,
    notes: qt.notes
      ? `${qt.notes} (แปลงจาก ${qt.doc_id})`
      : `แปลงจากใบเสนอราคา ${qt.doc_id}`,
    internal_notes: qt.internal_notes,
    source_qt_id: qt.doc_id,
  });
}

export interface SubmissionPlan {
  updatedDoc: BusinessDocument;
  updatedItems: Item[];
  stockMoves: StockLedgerEntry[];
  ledgerEntry: LedgerEntry | null;
}

/**
 * Pure domain planner for submitting a Draft document.
 * - For QT: transitions Draft -> Submitted without deducting stock or adding ledger revenue.
 * - For INV: validates master item existence AND stock across ALL Product lines before returning updates (Oversell Guard).
 */
export function planDocumentSubmission(
  doc: BusinessDocument,
  items: Item[],
  existingStockMoveIds: string[],
  existingLedgerIds: string[],
): SubmissionPlan {
  if (doc.status !== 'Draft') {
    throw new Error(
      `เอกสาร ${doc.doc_id} อยู่ในสถานะ ${doc.status} ไม่สามารถ Submit ซ้ำได้`,
    );
  }
  if (doc.items.length === 0 || doc.gross_amount <= 0) {
    throw new Error(
      `เอกสาร ${doc.doc_id} ต้องมีรายการสินค้า/บริการและยอดเงินมากกว่า 0 บาท`,
    );
  }

  if (doc.doc_type === 'QT') {
    return {
      updatedDoc: stripUndefined({
        ...doc,
        status: 'Submitted',
        stock_deducted: false,
      }),
      updatedItems: [],
      stockMoves: [],
      ledgerEntry: null,
    };
  }

  const itemMap = new Map(items.map((it) => [it.item_id, { ...it }]));
  const qtyNeededByItem = new Map<string, number>();

  for (const line of doc.items) {
    if (line.qty <= 0) {
      throw new Error(`จำนวนในรายการ ${line.item_name} ต้องมากกว่า 0`);
    }
    const masterItem = itemMap.get(line.item_id);
    if (!masterItem) {
      throw new Error(
        `ไม่พบรหัสสินค้า/บริการ ${line.item_id} (${line.item_name}) ในระบบ (อาจถูกลบไปแล้ว)`,
      );
    }
    if (masterItem.item_type === 'Product') {
      qtyNeededByItem.set(
        line.item_id,
        (qtyNeededByItem.get(line.item_id) ?? 0) + line.qty,
      );
    }
  }

  // Oversell Guard: validate ALL Product SKUs before producing any updates
  const updatedItems: Item[] = [];
  const stockMoves: StockLedgerEntry[] = [];
  const tempMoveIds = [...existingStockMoveIds];

  for (const [itemId, neededQty] of qtyNeededByItem.entries()) {
    const masterItem = itemMap.get(itemId)!;
    if (masterItem.current_stock < neededQty) {
      throw new Error(
        `สต็อกไม่พอสำหรับ ${masterItem.name} (${masterItem.item_id}): คงเหลือ ${masterItem.current_stock} ${masterItem.unit} ต้องการ ${neededQty} ${masterItem.unit}`,
      );
    }
    const newBalance = masterItem.current_stock - neededQty;
    const updatedItem: Item = { ...masterItem, current_stock: newBalance };
    updatedItems.push(updatedItem);

    const moveId = generateNextId('STK-MOVE-', tempMoveIds);
    tempMoveIds.push(moveId);

    stockMoves.push({
      move_id: moveId,
      date: doc.date,
      item_id: itemId,
      doc_ref: doc.doc_id,
      direction: 'OUT',
      qty_change: -neededQty,
      balance_after: newBalance,
      note: 'ตัดสต็อกอัตโนมัติเมื่อ Submit เอกสาร',
    });
  }

  const firstItemName = doc.items[0]?.item_name ?? doc.doc_id;
  const itemSummary =
    doc.items.length > 1
      ? `${firstItemName} และอีก ${doc.items.length - 1} รายการ`
      : firstItemName;
  const isRetail = updatedItems.length > 0;
  const ledgerId = generateNextId('LED-', existingLedgerIds);

  const ledgerEntry: LedgerEntry = {
    entry_id: ledgerId,
    date: doc.date,
    type: 'INCOME',
    category: isRetail ? 'รายได้จากการขายสินค้า' : 'รายได้ค่าบริการ',
    doc_ref: doc.doc_id,
    customer_id: doc.customer_id,
    description: `${itemSummary} - ${doc.customer_name}`,
    amount: doc.gross_amount,
    wht_amount: doc.wht_amount,
    status: 'Submitted',
    note: `บันทึกอัตโนมัติจากการ Submit ${doc.doc_id}`,
  };

  return {
    updatedDoc: stripUndefined({
      ...doc,
      status: 'Submitted',
      stock_deducted: updatedItems.length > 0,
    }),
    updatedItems,
    stockMoves,
    ledgerEntry,
  };
}

export interface CashSaleInput {
  date: string;
  method: string;
  note?: string;
}

export interface CashSalePlan {
  updatedDoc: BusinessDocument;
  updatedItems: Item[];
  stockMoves: StockLedgerEntry[];
  ledgerEntry: LedgerEntry;
}

/**
 * Pure domain planner for 1-click Cash Sale (Draft INV -> Submitted & Paid atomically).
 * Reuses planDocumentSubmission for Draft validation, item existence, Oversell Guard, and stock deduction.
 */
export function planCashSale(
  doc: BusinessDocument,
  items: Item[],
  existingStockMoveIds: string[],
  existingLedgerIds: string[],
  input: CashSaleInput,
): CashSalePlan {
  if (doc.doc_type !== 'INV') {
    throw new Error(
      'ฟังก์ชันขายสด (Submit & รับเงินทันที) ใช้ได้เฉพาะใบแจ้งหนี้/ออเดอร์ (INV) เท่านั้น',
    );
  }

  const subPlan = planDocumentSubmission(
    doc,
    items,
    existingStockMoveIds,
    existingLedgerIds,
  );

  const docVat =
    doc.vat_amount ?? round2(doc.gross_amount * (doc.vat_rate ?? 0));
  const cleanMethod = input.method.trim() || 'เงินสด';
  const cleanNote = input.note?.trim();

  const paymentRecord: PaymentRecord = stripUndefined({
    payment_id: `PAY-${doc.doc_id}-1`,
    date: input.date,
    amount_gross: doc.gross_amount,
    vat_amount: docVat > 0 ? docVat : undefined,
    wht_amount: doc.wht_amount,
    amount_net: doc.net_receivable,
    method: cleanMethod,
    note: cleanNote || 'ขายสด (รับชำระทันที)',
  });

  const updatedDoc: BusinessDocument = stripUndefined({
    ...subPlan.updatedDoc,
    status: 'Paid',
    paid_date: input.date,
    payments: [paymentRecord],
    paid_amount: doc.gross_amount,
    paid_vat_amount: docVat > 0 ? docVat : undefined,
    paid_wht_amount: doc.wht_amount,
    paid_net_amount: doc.net_receivable,
  });

  const ledgerEntry: LedgerEntry = stripUndefined({
    ...subPlan.ledgerEntry!,
    status: 'Paid',
    note: `ขายสด · รับชำระครบแล้ว ${input.date} (${cleanMethod})${cleanNote ? ` · ${cleanNote}` : ''}`,
  });

  return {
    updatedDoc,
    updatedItems: subPlan.updatedItems,
    stockMoves: subPlan.stockMoves,
    ledgerEntry,
  };
}

export interface MarkPaidPlan {
  updatedDoc: BusinessDocument;
  updatedLedgerEntries: LedgerEntry[];
}

export function planMarkAsPaid(
  doc: BusinessDocument,
  ledger: LedgerEntry[],
  paidDate: string,
): MarkPaidPlan {
  if (doc.doc_type !== 'INV') {
    throw new Error('สามารถบันทึกรับเงินได้เฉพาะใบแจ้งหนี้/ออเดอร์ (INV) เท่านั้น');
  }
  if (doc.status !== 'Submitted') {
    throw new Error(
      `เอกสาร ${doc.doc_id} ต้องอยู่ในสถานะ Submitted ก่อนจึงจะบันทึกรับชำระได้ (ปัจจุบัน: ${doc.status})`,
    );
  }

  const updatedDoc: BusinessDocument = stripUndefined({
    ...doc,
    status: 'Paid',
    paid_date: paidDate,
  });

  const updatedLedgerEntries = ledger
    .filter((entry) => entry.type === 'INCOME' && entry.doc_ref === doc.doc_id)
    .map((entry) => ({
      ...entry,
      status: 'Paid' as const,
      note: `รับชำระแล้ว ${paidDate}`,
    }));

  return {
    updatedDoc,
    updatedLedgerEntries,
  };
}

export interface RecordPaymentInput {
  amountGross: number;
  date: string;
  method: string;
  note?: string;
}

export interface RecordPaymentPlan {
  updatedDoc: BusinessDocument;
  updatedLedgerEntries: LedgerEntry[];
  newLedgerEntries: LedgerEntry[];
}

export function planRecordPayment(
  doc: BusinessDocument,
  existingLedger: LedgerEntry[],
  existingLedgerIds: string[],
  input: RecordPaymentInput,
): RecordPaymentPlan {
  if (doc.doc_type !== 'INV') {
    throw new Error('สามารถบันทึกรับชำระได้เฉพาะใบแจ้งหนี้/ออเดอร์ (INV) เท่านั้น');
  }
  if (doc.status !== 'Submitted' && doc.status !== 'Partial') {
    throw new Error(
      `เอกสาร ${doc.doc_id} อยู่ในสถานะ ${doc.status} ไม่สามารถรับชำระเพิ่มได้`,
    );
  }

  const progress = getDocumentPaymentProgress(doc);
  const reqGross = round2(Number(input.amountGross) || 0);
  if (reqGross <= 0) {
    throw new Error('ยอดรับชำระต้องมากกว่า 0 บาท');
  }
  if (reqGross > progress.remainingGross + 0.01) {
    throw new Error(
      `ยอดรับชำระ (฿${reqGross.toFixed(2)}) เกินยอดค้างชำระคงเหลือ (฿${progress.remainingGross.toFixed(2)})`,
    );
  }

  const appliedGross = Math.min(reqGross, progress.remainingGross);
  const remainingAfter = round2(Math.max(0, progress.remainingGross - appliedGross));
  const isFinal = remainingAfter <= 0.01;

  const docVat =
    doc.vat_amount ?? round2(doc.gross_amount * (doc.vat_rate ?? 0));
  const instVat = isFinal
    ? round2(docVat - progress.paidVat)
    : round2(appliedGross * (doc.vat_rate || 0));
  const instWht = isFinal
    ? round2(doc.wht_amount - progress.paidWht)
    : round2(appliedGross * (doc.wht_rate || 0));
  const instNet = round2(appliedGross + instVat - instWht);

  const newPaidGross = isFinal
    ? doc.gross_amount
    : round2(progress.paidGross + appliedGross);
  const newPaidVat = isFinal ? docVat : round2(progress.paidVat + instVat);
  const newPaidWht = isFinal
    ? doc.wht_amount
    : round2(progress.paidWht + instWht);
  const newPaidNet = isFinal
    ? doc.net_receivable
    : round2(progress.paidNet + instNet);

  const prevPayments = doc.payments ?? [];
  const paymentRecord: PaymentRecord = stripUndefined({
    payment_id: `PAY-${doc.doc_id}-${prevPayments.length + 1}`,
    date: input.date,
    amount_gross: appliedGross,
    vat_amount: instVat > 0 ? instVat : undefined,
    wht_amount: instWht,
    amount_net: instNet,
    method: input.method.trim() || 'โอนบัญชี/PromptPay',
    note: input.note?.trim() || undefined,
  });

  const updatedDoc: BusinessDocument = stripUndefined({
    ...doc,
    status: isFinal ? 'Paid' : 'Partial',
    paid_date: isFinal ? input.date : '',
    payments: [...prevPayments, paymentRecord],
    paid_amount: newPaidGross,
    paid_vat_amount: newPaidVat > 0 ? newPaidVat : undefined,
    paid_wht_amount: newPaidWht,
    paid_net_amount: newPaidNet,
  });

  const openLedgerEntry = existingLedger.find(
    (entry) =>
      entry.type === 'INCOME' &&
      entry.doc_ref === doc.doc_id &&
      entry.status === 'Submitted',
  );

  const updatedLedgerEntries: LedgerEntry[] = [];
  const newLedgerEntries: LedgerEntry[] = [];

  if (!openLedgerEntry) {
    const newId = generateNextId('LED-PAY-', existingLedgerIds);
    newLedgerEntries.push({
      entry_id: newId,
      date: input.date,
      type: 'INCOME',
      category: doc.stock_deducted ? 'รายได้จากการขายสินค้า' : 'รายได้ค่าบริการ',
      doc_ref: doc.doc_id,
      customer_id: doc.customer_id,
      description: `รับชำระ (${doc.doc_id}) - ${doc.customer_name}`,
      amount: appliedGross,
      wht_amount: instWht,
      status: 'Paid',
      note: `${paymentRecord.method}${paymentRecord.note ? ` · ${paymentRecord.note}` : ''}`,
    });
  } else if (isFinal) {
    updatedLedgerEntries.push({
      ...openLedgerEntry,
      status: 'Paid',
      note: `รับชำระครบแล้ว ${input.date} (${paymentRecord.method})`,
    });
  } else {
    updatedLedgerEntries.push({
      ...openLedgerEntry,
      amount: remainingAfter,
      wht_amount: round2(Math.max(0, doc.wht_amount - newPaidWht)),
      status: 'Submitted',
      note: `มัดจำ/ชำระแล้ว ฿${newPaidGross.toLocaleString()} (คงเหลือ ฿${remainingAfter.toLocaleString()})`,
    });
    const newId = generateNextId('LED-PAY-', existingLedgerIds);
    newLedgerEntries.push({
      entry_id: newId,
      date: input.date,
      type: 'INCOME',
      category: openLedgerEntry.category,
      doc_ref: doc.doc_id,
      customer_id: doc.customer_id,
      description: `รับชำระงวดที่ ${prevPayments.length + 1} (${doc.doc_id}) - ${doc.customer_name}`,
      amount: appliedGross,
      wht_amount: instWht,
      status: 'Paid',
      note: `รับเงิน ${input.date} (${paymentRecord.method})${paymentRecord.note ? ` · ${paymentRecord.note}` : ''}`,
    });
  }

  return { updatedDoc, updatedLedgerEntries, newLedgerEntries };
}

export interface IssueCreditNoteInput {
  date: string;
  amountGross: number;
  reason: string;
  restockItems: boolean;
}

export interface CreditNotePlan {
  creditNoteDoc: BusinessDocument;
  restoredItems: Item[];
  stockMoves: StockLedgerEntry[];
  ledgerEntry: LedgerEntry;
}

export function planCreditNote(
  originalInv: BusinessDocument,
  items: Item[],
  existingDocIds: string[],
  existingMoveIds: string[],
  existingLedgerIds: string[],
  input: IssueCreditNoteInput,
): CreditNotePlan {
  if (originalInv.doc_type !== 'INV') {
    throw new Error('สามารถออกใบลดหนี้ (CN) อ้างอิงได้เฉพาะใบแจ้งหนี้/ออเดอร์ (INV) เท่านั้น');
  }
  if (
    originalInv.status !== 'Submitted' &&
    originalInv.status !== 'Partial' &&
    originalInv.status !== 'Paid'
  ) {
    throw new Error(
      `ไม่สามารถออกใบลดหนี้ให้เอกสารสถานะ ${originalInv.status} ได้`,
    );
  }

  const amountGross = round2(Number(input.amountGross) || 0);
  if (amountGross <= 0 || amountGross > originalInv.gross_amount + 0.01) {
    throw new Error(
      `ยอดใบลดหนี้ต้องอยู่ระหว่าง 0.01 ถึง ฿${originalInv.gross_amount.toFixed(2)}`,
    );
  }

  const appliedGross = Math.min(amountGross, originalInv.gross_amount);
  const vatRate = Math.min(1, Math.max(0, originalInv.vat_rate || 0));
  const vatAmount = vatRate > 0 ? round2(appliedGross * vatRate) : 0;
  const grandTotal = round2(appliedGross + vatAmount);
  const whtAmount = round2(appliedGross * (originalInv.wht_rate || 0));
  const netReceivable = round2(grandTotal - whtAmount);
  const cnId = generateNextId('CN-', existingDocIds);

  const shouldRestock = Boolean(input.restockItems && originalInv.stock_deducted);
  const restoredItems: Item[] = [];
  const stockMoves: StockLedgerEntry[] = [];
  const tempMoveIds = [...existingMoveIds];

  if (shouldRestock) {
    const itemMap = new Map(items.map((it) => [it.item_id, { ...it }]));
    const qtyToRestore = new Map<string, number>();
    for (const line of originalInv.items) {
      const master = itemMap.get(line.item_id);
      if (master && master.item_type === 'Product') {
        qtyToRestore.set(
          line.item_id,
          (qtyToRestore.get(line.item_id) ?? 0) + line.qty,
        );
      }
    }
    for (const [itemId, qty] of qtyToRestore.entries()) {
      const master = itemMap.get(itemId);
      if (!master) continue;
      const nextBal = master.current_stock + qty;
      restoredItems.push({ ...master, current_stock: nextBal });
      const moveId = generateNextId('STK-CN-', tempMoveIds);
      tempMoveIds.push(moveId);
      stockMoves.push({
        move_id: moveId,
        date: input.date,
        item_id: itemId,
        doc_ref: cnId,
        direction: 'IN',
        qty_change: qty,
        balance_after: nextBal,
        note: `รับคืนสินค้าตามใบลดหนี้ ${cnId} (อ้างอิง ${originalInv.doc_id})`,
      });
    }
  }

  const isFullCredit = Math.abs(appliedGross - originalInv.gross_amount) < 0.01;
  const cnItems: DocumentLineItem[] =
    isFullCredit && shouldRestock
      ? originalInv.items.map((l) => ({ ...l }))
      : [
          {
            item_id: originalInv.items[0]?.item_id ?? 'CN-ADJ',
            item_name: `ใบลดหนี้อ้างอิง ${originalInv.doc_id}: ${input.reason.trim() || 'ส่วนลด/คืนสินค้า'}`,
            qty: 1,
            unit_price: appliedGross,
            cost_price: 0,
            line_total: appliedGross,
          },
        ];

  const creditNoteDoc: BusinessDocument = stripUndefined({
    doc_id: cnId,
    doc_type: 'CN',
    date: input.date,
    due_date: input.date,
    customer_id: originalInv.customer_id,
    customer_name: originalInv.customer_name,
    items: cnItems,
    gross_amount: appliedGross,
    vat_rate: vatRate > 0 ? vatRate : undefined,
    vat_amount: vatRate > 0 ? vatAmount : undefined,
    grand_total: vatRate > 0 ? grandTotal : undefined,
    wht_rate: originalInv.wht_rate,
    wht_amount: whtAmount,
    net_receivable: netReceivable,
    gp_fee: 0,
    shipping_cost: 0,
    ad_spend: 0,
    status: 'Submitted',
    paid_date: input.date,
    stock_deducted: false,
    source_inv_id: originalInv.doc_id,
    notes: input.reason.trim() || `ลดหนี้จาก ${originalInv.doc_id}`,
  });

  const ledgerId = generateNextId('LED-CN-', existingLedgerIds);
  const ledgerEntry: LedgerEntry = {
    entry_id: ledgerId,
    date: input.date,
    type: 'EXPENSE',
    category: 'ใบลดหนี้/รับคืนสินค้า (Credit Note)',
    doc_ref: cnId,
    customer_id: originalInv.customer_id,
    description: `ใบลดหนี้ ${cnId} อ้างอิง ${originalInv.doc_id}: ${input.reason.trim() || 'ปรับลดยอด'}`,
    amount: appliedGross,
    wht_amount: whtAmount,
    status: 'Paid',
    note: `อ้างอิง ${originalInv.doc_id}${shouldRestock ? ' · คืนสต็อกแล้ว' : ''}`,
  };

  return {
    creditNoteDoc,
    restoredItems,
    stockMoves,
    ledgerEntry,
  };
}

export interface CancelPlan {
  updatedDoc: BusinessDocument;
  restoredItems: Item[];
  compensatingStockMoves: StockLedgerEntry[];
  reversedLedgerIds: string[];
}

export function planDocumentCancellation(
  doc: BusinessDocument,
  items: Item[],
  ledger: LedgerEntry[],
  existingStockMoveIds: string[],
  cancelDate: string,
): CancelPlan {
  if (doc.status === 'Cancelled') {
    throw new Error(`เอกสาร ${doc.doc_id} ถูกยกเลิกไปแล้ว`);
  }

  const restoredItems: Item[] = [];
  const compensatingStockMoves: StockLedgerEntry[] = [];
  const tempMoveIds = [...existingStockMoveIds];

  if (doc.doc_type === 'INV' && doc.stock_deducted) {
    const itemMap = new Map(items.map((it) => [it.item_id, { ...it }]));
    const qtyToRestore = new Map<string, number>();

    for (const line of doc.items) {
      const master = itemMap.get(line.item_id);
      if (master && master.item_type === 'Product') {
        qtyToRestore.set(
          line.item_id,
          (qtyToRestore.get(line.item_id) ?? 0) + line.qty,
        );
      }
    }

    for (const [itemId, qty] of qtyToRestore.entries()) {
      const master = itemMap.get(itemId);
      if (!master) continue;
      const newBalance = master.current_stock + qty;
      restoredItems.push({ ...master, current_stock: newBalance });

      const moveId = generateNextId('STK-REV-', tempMoveIds);
      tempMoveIds.push(moveId);

      compensatingStockMoves.push({
        move_id: moveId,
        date: cancelDate,
        item_id: itemId,
        doc_ref: doc.doc_id,
        direction: 'IN',
        qty_change: qty,
        balance_after: newBalance,
        note: `คืนสต็อกอัตโนมัติจากการยกเลิก ${doc.doc_id}`,
      });
    }
  }

  const reversedLedgerIds = ledger
    .filter((entry) => entry.type === 'INCOME' && entry.doc_ref === doc.doc_id)
    .map((entry) => entry.entry_id);

  return {
    updatedDoc: stripUndefined({
      ...doc,
      status: 'Cancelled',
      stock_deducted: false,
    }),
    restoredItems,
    compensatingStockMoves,
    reversedLedgerIds,
  };
}

export interface StockPurchaseExpenseInput {
  amount: number;
  vatAmount?: number;
  taxInvoiceNo?: string;
  vendorName?: string;
  vendorTaxId?: string;
}

export interface StockAdjustmentPlan {
  updatedItem: Item;
  stockMove: StockLedgerEntry;
  ledgerEntry?: LedgerEntry;
}

export function planStockAdjustment(
  item: Item,
  direction: StockDirection,
  qty: number,
  date: string,
  existingMoveIds: string[],
  note: string,
  existingLedgerIds: string[] = [],
  purchaseExpense?: StockPurchaseExpenseInput,
): StockAdjustmentPlan {
  if (item.item_type !== 'Product') {
    throw new Error(`${item.name} เป็นบริการ (Service) ไม่มีสต็อกสินค้าให้ปรับยอด`);
  }
  const cleanQty = Math.floor(Number(qty) || 0);
  if (cleanQty <= 0) {
    throw new Error('จำนวนที่ปรับสต็อกต้องมากกว่า 0');
  }

  const delta = direction === 'IN' ? cleanQty : -cleanQty;
  const newBalance = item.current_stock + delta;
  if (newBalance < 0) {
    throw new Error(
      `สต็อกไม่พอสำหรับ ${item.name}: คงเหลือ ${item.current_stock} ${item.unit} ไม่สามารถตัดออก ${cleanQty} ${item.unit}`,
    );
  }

  const moveId = generateNextId('STK-ADJ-', existingMoveIds);
  const stockMove: StockLedgerEntry = {
    move_id: moveId,
    date,
    item_id: item.item_id,
    doc_ref: 'MANUAL-ADJ',
    direction,
    qty_change: delta,
    balance_after: newBalance,
    note:
      note.trim() ||
      (direction === 'IN' ? 'รับสินค้าเข้าคลัง' : 'ปรับลดสต็อก'),
  };
  const updatedItem: Item = { ...item, current_stock: newBalance };

  if (direction === 'IN' && purchaseExpense) {
    const cleanAmount = round2(Number(purchaseExpense.amount) || 0);
    if (cleanAmount <= 0) {
      throw new Error('ยอดซื้อสินค้าเข้าคลังต้องมากกว่า 0 บาท');
    }
    const cleanVat = round2(Math.max(0, Number(purchaseExpense.vatAmount) || 0));
    const entryId = generateNextId('LED-STK-', existingLedgerIds);
    const ledgerEntry: LedgerEntry = stripUndefined({
      entry_id: entryId,
      date,
      type: 'EXPENSE',
      category: 'ซื้อสินค้าเข้าคลัง (Stock Purchase)',
      doc_ref: purchaseExpense.taxInvoiceNo?.trim() || stockMove.move_id,
      customer_id: '',
      description: `ซื้อสินค้าเข้าคลัง: ${item.name} (+${cleanQty} ${item.unit})`,
      amount: cleanAmount,
      wht_amount: 0,
      status: 'Paid',
      note: note.trim() || `รับสินค้าเข้าคลัง ${item.item_id}`,
      vat_amount: cleanVat > 0 ? cleanVat : undefined,
      tax_invoice_no: purchaseExpense.taxInvoiceNo?.trim() || undefined,
      vendor_name: purchaseExpense.vendorName?.trim() || undefined,
      vendor_tax_id: purchaseExpense.vendorTaxId?.trim() || undefined,
    });
    return { updatedItem, stockMove, ledgerEntry };
  }

  return { updatedItem, stockMove };
}

/**
 * Merges imported CSV items without clobbering `current_stock` or `opening_stock`
 * for existing Product SKUs (preserves real physical stock & audit trail).
 */
export function mergeImportedItems(
  existingItems: Item[],
  incomingItems: Item[],
): { mergedAll: Item[]; upsertedItems: Item[] } {
  const existingMap = new Map(existingItems.map((it) => [it.item_id, it]));
  const upsertedItems: Item[] = [];

  for (const row of incomingItems) {
    const prev = existingMap.get(row.item_id);
    let resolved: Item;
    if (!prev) {
      resolved =
        row.item_type === 'Service'
          ? { ...row, opening_stock: 0, current_stock: 0, reorder_point: 0 }
          : { ...row, current_stock: row.opening_stock };
    } else if (row.item_type === 'Service') {
      resolved = {
        ...row,
        opening_stock: 0,
        current_stock: 0,
        reorder_point: 0,
      };
    } else if (prev.item_type === 'Service') {
      // Switching Service -> Product initializes stock from CSV opening_stock
      resolved = { ...row, current_stock: row.opening_stock };
    } else {
      // Existing Product: keep live current_stock & original opening_stock intact!
      resolved = {
        ...row,
        opening_stock: prev.opening_stock,
        current_stock: prev.current_stock,
      };
    }
    existingMap.set(row.item_id, resolved);
    upsertedItems.push(resolved);
  }

  return {
    mergedAll: Array.from(existingMap.values()),
    upsertedItems,
  };
}
