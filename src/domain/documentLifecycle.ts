import type {
  BusinessDocument,
  DocumentLineItem,
  Item,
  LedgerEntry,
  StockDirection,
  StockLedgerEntry,
} from '../types/solonexos';
import { round2 } from './calculations';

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

  const grossAmount = round2(
    normalizedItems.reduce((sum, l) => sum + l.line_total, 0),
  );
  const whtRate = Math.min(1, Math.max(0, Number(doc.wht_rate) || 0));
  const whtAmount = round2(grossAmount * whtRate);
  const netReceivable = round2(grossAmount - whtAmount);

  return stripUndefined({
    ...doc,
    items: normalizedItems,
    gross_amount: grossAmount,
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

  return { updatedDoc, updatedLedgerEntries };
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

export interface StockAdjustmentPlan {
  updatedItem: Item;
  stockMove: StockLedgerEntry;
}

export function planStockAdjustment(
  item: Item,
  direction: StockDirection,
  qty: number,
  date: string,
  existingMoveIds: string[],
  note: string,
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
  return {
    updatedItem: { ...item, current_stock: newBalance },
    stockMove: {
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
    },
  };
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
