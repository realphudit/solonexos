import Papa from 'papaparse';
import type {
  BusinessDocument,
  Customer,
  CustomerType,
  Item,
  ItemType,
  LedgerEntry,
  LedgerStatus,
  LedgerType,
  StockLedgerEntry,
} from '../types/solonexos';
import { assertSafeDocId } from './documentLifecycle';

export const UTF8_BOM = '\uFEFF';

export const CUSTOMERS_HEADERS = [
  'customer_id',
  'name',
  'customer_type',
  'phone',
  'email',
  'province',
  'tax_id',
  'notes',
] as const;

export const ITEMS_HEADERS = [
  'item_id',
  'name',
  'item_type',
  'unit',
  'selling_price',
  'cost_price',
  'opening_stock',
  'reorder_point',
] as const;

export const LEDGER_HEADERS = [
  'entry_id',
  'date',
  'type',
  'category',
  'doc_ref',
  'customer_id',
  'description',
  'amount',
  'wht_amount',
  'status',
  'note',
] as const;

export const DOCUMENTS_HEADERS = [
  'doc_id',
  'doc_type',
  'date',
  'due_date',
  'customer_id',
  'customer_name',
  'items_summary',
  'gross_amount',
  'wht_rate',
  'wht_amount',
  'net_receivable',
  'paid_amount',
  'gp_fee',
  'shipping_cost',
  'ad_spend',
  'status',
  'paid_date',
  'notes',
] as const;

export const STOCK_LEDGER_HEADERS = [
  'move_id',
  'date',
  'item_id',
  'doc_ref',
  'direction',
  'qty_change',
  'balance_after',
  'note',
] as const;

const VALID_CUSTOMER_TYPES: ReadonlySet<string> = new Set([
  'B2B',
  'SME',
  'Retail',
  'Platform',
]);
const VALID_ITEM_TYPES: ReadonlySet<string> = new Set(['Service', 'Product']);
const VALID_LEDGER_TYPES: ReadonlySet<string> = new Set(['INCOME', 'EXPENSE']);
const VALID_LEDGER_STATUS: ReadonlySet<string> = new Set([
  'Paid',
  'Submitted',
]);

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Neutralizes spreadsheet formula injection (e.g., =CMD(), +..., -..., @...)
 * on non-numeric string cells when exporting CSVs for Excel/Sheets.
 */
export function sanitizeCsvCell(value: string | number): string | number {
  if (typeof value === 'number') return value;
  const trimmed = value.trimStart();
  if (/^[=+\-@\t\r]/.test(trimmed) && !/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return `'${value}`;
  }
  return value;
}

function parseAndValidateCsv(
  rawCsv: string,
  expectedHeaders: readonly string[],
  entityLabel: string,
): Record<string, string>[] {
  const cleanText = stripBom(rawCsv).trim();
  if (!cleanText) {
    throw new Error(`ไฟล์ ${entityLabel} ว่างเปล่า กรุณาตรวจสอบข้อมูล`);
  }

  const parsed = Papa.parse<Record<string, string>>(cleanText, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(
      `ไม่สามารถอ่านไฟล์ CSV (${entityLabel}): ${parsed.errors[0].message}`,
    );
  }

  const actualHeaders = parsed.meta.fields ?? [];
  const missing = expectedHeaders.filter((h) => !actualHeaders.includes(h));
  const extra = actualHeaders.filter((h) => !expectedHeaders.includes(h));

  if (
    missing.length > 0 ||
    extra.length > 0 ||
    actualHeaders.length !== expectedHeaders.length
  ) {
    throw new Error(
      `หัวคอลัมน์ไฟล์ ${entityLabel} ไม่ตรงมาตรฐาน SoloNexOS (ต้องมี ${expectedHeaders.length} คอลัมน์: ${expectedHeaders.join(', ')})` +
        (missing.length ? ` | ขาด: ${missing.join(', ')}` : '') +
        (extra.length ? ` | เกิน: ${extra.join(', ')}` : ''),
    );
  }

  return parsed.data;
}

function toNonNegativeNumber(raw: string | undefined, fallback = 0): number {
  const cleaned = String(raw ?? '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return fallback;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`ค่าตัวเลขไม่ถูกต้องหรือติดลบ: "${raw}"`);
  }
  return num;
}

export function parseCustomersCsv(rawCsv: string): Customer[] {
  const rows = parseAndValidateCsv(rawCsv, CUSTOMERS_HEADERS, 'customers.csv');
  return rows.map((row, idx) => {
    const lineNo = idx + 2;
    const customer_id = assertSafeDocId(
      row.customer_id ?? '',
      `customers.csv แถว ${lineNo} customer_id`,
    );
    const name = (row.name ?? '').trim();
    const customer_type = (row.customer_type ?? '').trim();
    if (!name) {
      throw new Error(`customers.csv แถวที่ ${lineNo}: name ห้ามว่าง`);
    }
    if (!VALID_CUSTOMER_TYPES.has(customer_type)) {
      throw new Error(
        `customers.csv แถวที่ ${lineNo}: customer_type "${customer_type}" ต้องเป็น B2B, SME, Retail หรือ Platform`,
      );
    }
    return {
      customer_id,
      name,
      customer_type: customer_type as CustomerType,
      phone: (row.phone ?? '').trim(),
      email: (row.email ?? '').trim(),
      province: (row.province ?? '').trim(),
      tax_id: (row.tax_id ?? '').trim(),
      notes: (row.notes ?? '').trim(),
    };
  });
}

export function parseItemsCsv(rawCsv: string): Item[] {
  const rows = parseAndValidateCsv(rawCsv, ITEMS_HEADERS, 'items.csv');
  return rows.map((row, idx) => {
    const lineNo = idx + 2;
    const item_id = assertSafeDocId(
      row.item_id ?? '',
      `items.csv แถว ${lineNo} item_id`,
    );
    const name = (row.name ?? '').trim();
    const item_type = (row.item_type ?? '').trim();
    if (!name) {
      throw new Error(`items.csv แถวที่ ${lineNo}: name ห้ามว่าง`);
    }
    if (!VALID_ITEM_TYPES.has(item_type)) {
      throw new Error(
        `items.csv แถวที่ ${lineNo}: item_type "${item_type}" ต้องเป็น Service หรือ Product`,
      );
    }
    const openingStock = Math.round(toNonNegativeNumber(row.opening_stock, 0));
    const reorderPoint = Math.round(toNonNegativeNumber(row.reorder_point, 0));
    return {
      item_id,
      name,
      item_type: item_type as ItemType,
      unit: (row.unit ?? '').trim() || 'หน่วย',
      selling_price: toNonNegativeNumber(row.selling_price, 0),
      cost_price: toNonNegativeNumber(row.cost_price, 0),
      opening_stock: item_type === 'Service' ? 0 : openingStock,
      current_stock: item_type === 'Service' ? 0 : openingStock,
      reorder_point: item_type === 'Service' ? 0 : reorderPoint,
    };
  });
}

export function parseLedgerCsv(rawCsv: string): LedgerEntry[] {
  const rows = parseAndValidateCsv(rawCsv, LEDGER_HEADERS, 'ledger.csv');
  return rows.map((row, idx) => {
    const lineNo = idx + 2;
    const entry_id = assertSafeDocId(
      row.entry_id ?? '',
      `ledger.csv แถว ${lineNo} entry_id`,
    );
    const date = (row.date ?? '').trim();
    const type = (row.type ?? '').trim();
    const category = (row.category ?? '').trim();
    const status = (row.status ?? '').trim();

    if (!date || !category) {
      throw new Error(
        `ledger.csv แถวที่ ${lineNo}: date และ category ห้ามว่าง`,
      );
    }
    if (!VALID_LEDGER_TYPES.has(type)) {
      throw new Error(
        `ledger.csv แถวที่ ${lineNo}: type "${type}" ต้องเป็น INCOME หรือ EXPENSE`,
      );
    }
    if (!VALID_LEDGER_STATUS.has(status)) {
      throw new Error(
        `ledger.csv แถวที่ ${lineNo}: status "${status}" ต้องเป็น Paid หรือ Submitted`,
      );
    }

    return {
      entry_id,
      date,
      type: type as LedgerType,
      category,
      doc_ref: (row.doc_ref ?? '').trim(),
      customer_id: (row.customer_id ?? '').trim(),
      description: (row.description ?? '').trim(),
      amount: toNonNegativeNumber(row.amount, 0),
      wht_amount: toNonNegativeNumber(row.wht_amount, 0),
      status: status as LedgerStatus,
      note: (row.note ?? '').trim(),
    };
  });
}

export function unparseWithBom(
  fields: readonly string[],
  rows: (string | number)[][],
): string {
  const safeRows = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)));
  const csvBody = Papa.unparse(
    {
      fields: [...fields],
      data: safeRows,
    },
    { newline: '\r\n' },
  );
  return `${UTF8_BOM}${csvBody}\r\n`;
}

export function exportCustomersCsv(customers: Customer[]): string {
  return unparseWithBom(
    CUSTOMERS_HEADERS,
    customers.map((c) => [
      c.customer_id,
      c.name,
      c.customer_type,
      c.phone,
      c.email,
      c.province,
      c.tax_id,
      c.notes,
    ]),
  );
}

export function exportItemsCsv(items: Item[]): string {
  return unparseWithBom(
    ITEMS_HEADERS,
    items.map((it) => [
      it.item_id,
      it.name,
      it.item_type,
      it.unit,
      it.selling_price.toFixed(2),
      it.cost_price.toFixed(2),
      it.opening_stock,
      it.reorder_point,
    ]),
  );
}

export function exportLedgerCsv(ledger: LedgerEntry[]): string {
  return unparseWithBom(
    LEDGER_HEADERS,
    ledger.map((e) => [
      e.entry_id,
      e.date,
      e.type,
      e.category,
      e.doc_ref,
      e.customer_id,
      e.description,
      e.amount.toFixed(2),
      e.wht_amount.toFixed(2),
      e.status,
      e.note,
    ]),
  );
}

export function exportDocumentsCsv(documents: BusinessDocument[]): string {
  return unparseWithBom(
    DOCUMENTS_HEADERS,
    documents.map((d) => {
      const paidAmt =
        d.paid_amount ?? (d.status === 'Paid' ? d.gross_amount : 0);
      const summary = d.items
        .map((l) => `${l.item_id}:${l.item_name} x${l.qty}`)
        .join('; ');
      return [
        d.doc_id,
        d.doc_type,
        d.date,
        d.due_date,
        d.customer_id,
        d.customer_name,
        summary,
        d.gross_amount.toFixed(2),
        d.wht_rate.toFixed(4),
        d.wht_amount.toFixed(2),
        d.net_receivable.toFixed(2),
        paidAmt.toFixed(2),
        (d.gp_fee || 0).toFixed(2),
        (d.shipping_cost || 0).toFixed(2),
        (d.ad_spend || 0).toFixed(2),
        d.status,
        d.paid_date,
        d.notes ?? '',
      ];
    }),
  );
}

export function exportStockLedgerCsv(moves: StockLedgerEntry[]): string {
  return unparseWithBom(
    STOCK_LEDGER_HEADERS,
    moves.map((m) => [
      m.move_id,
      m.date,
      m.item_id,
      m.doc_ref,
      m.direction,
      m.qty_change,
      m.balance_after,
      m.note,
    ]),
  );
}
