import fs from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import {
  DOCUMENTS_HEADERS,
  STOCK_LEDGER_HEADERS,
  UTF8_BOM,
  exportCustomersCsv,
  exportDocumentsCsv,
  exportItemsCsv,
  exportLedgerCsv,
  exportStockLedgerCsv,
  parseCustomersCsv,
  parseItemsCsv,
  parseLedgerCsv,
  sanitizeCsvCell,
} from '../src/domain/csvBridge';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import { LocalStorageAdapter } from '../src/services/localStorageAdapter';

const SEED_DIR = path.resolve(process.cwd(), 'seed-data');

describe('1-Click CSV Bridge (8/8/11 Strict Schema & UTF-8 BOM)', () => {
  it('parses all 6 reference seed-data CSV files cleanly', () => {
    const aCust = parseCustomersCsv(
      fs.readFileSync(path.join(SEED_DIR, 'CaseA_customers.csv'), 'utf8'),
    );
    const aItems = parseItemsCsv(
      fs.readFileSync(path.join(SEED_DIR, 'CaseA_items.csv'), 'utf8'),
    );
    const aLedger = parseLedgerCsv(
      fs.readFileSync(path.join(SEED_DIR, 'CaseA_ledger.csv'), 'utf8'),
    );
    expect(aCust).toHaveLength(6);
    expect(aItems).toHaveLength(5);
    expect(aLedger).toHaveLength(19);

    const bCust = parseCustomersCsv(
      fs.readFileSync(path.join(SEED_DIR, 'CaseB_customers.csv'), 'utf8'),
    );
    const bItems = parseItemsCsv(
      fs.readFileSync(path.join(SEED_DIR, 'CaseB_items.csv'), 'utf8'),
    );
    const bLedger = parseLedgerCsv(
      fs.readFileSync(path.join(SEED_DIR, 'CaseB_ledger.csv'), 'utf8'),
    );
    expect(bCust).toHaveLength(6);
    expect(bItems).toHaveLength(6);
    expect(bLedger).toHaveLength(27);
  });

  it('rejects malformed headers, invalid enums, and unsafe path IDs (/)', () => {
    expect(() => parseCustomersCsv('customer_id,name\nC01,Test')).toThrow(
      /หัวคอลัมน์ไฟล์ customers\.csv ไม่ตรงมาตรฐาน/,
    );
    expect(() =>
      parseCustomersCsv(
        'customer_id,name,customer_type,phone,email,province,tax_id,notes\nCUST/01,Test,B2B,,,,,',
      ),
    ).toThrow(/ไม่ถูกต้อง/);
    expect(() =>
      parseItemsCsv(
        'item_id,name,item_type,unit,selling_price,cost_price,opening_stock,reorder_point\nX1,Test,InvalidType,pcs,100,50,1,1',
      ),
    ).toThrow(/Service หรือ Product/);
  });

  it('exports UTF-8 BOM, preserves opening_stock, neutralizes CSV formula injection & preserves live stock on re-import [B3]', async () => {
    const caseA = createCaseASeed();
    const caseB = createCaseBSeed();

    const custCsv = exportCustomersCsv(caseA.customers);
    const itemsCsv = exportItemsCsv(caseB.items);
    const ledgerCsv = exportLedgerCsv(caseA.ledger);

    expect(custCsv.startsWith(UTF8_BOM)).toBe(true);
    expect(itemsCsv.startsWith(UTF8_BOM)).toBe(true);
    expect(ledgerCsv.startsWith(UTF8_BOM)).toBe(true);

    expect(parseCustomersCsv(custCsv)).toHaveLength(6);
    // opening_stock is preserved on export (140 for SKU-02, not current_stock=30)
    expect(parseItemsCsv(itemsCsv)[1].opening_stock).toBe(140);
    expect(parseLedgerCsv(ledgerCsv)).toHaveLength(19);

    expect(sanitizeCsvCell('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(sanitizeCsvCell('-780.00')).toBe('-780.00');

    // Mock window.localStorage in Node to verify LocalStorageAdapter.importItems preserves current_stock
    const store = new Map<string, string>();
    const prevWindow = (globalThis as unknown as { window?: unknown }).window;
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };
    try {
      const adapter = new LocalStorageAdapter('caseB');
      await adapter.importItems(parseItemsCsv(itemsCsv));
      const reloaded = await adapter.loadAll();
      const sku02 = reloaded.items.find((i) => i.item_id === 'SKU-02')!;
      expect(sku02.current_stock).toBe(30);
      expect(sku02.opening_stock).toBe(140);
    } finally {
      (globalThis as unknown as { window?: unknown }).window = prevWindow;
    }
  });

  it('exports complete 5-table accountant CSVs (18-col documents.csv & 8-col stock_ledger.csv) with UTF-8 BOM', () => {
    const caseB = createCaseBSeed();
    const docsWithFormula = [
      { ...caseB.documents[0], notes: '=SUM(A1:A5)' },
      ...caseB.documents.slice(1),
    ];

    const docsCsv = exportDocumentsCsv(docsWithFormula);
    const stockCsv = exportStockLedgerCsv(caseB.stockLedger);

    expect(docsCsv.startsWith(UTF8_BOM)).toBe(true);
    expect(stockCsv.startsWith(UTF8_BOM)).toBe(true);

    const parsedDocs = Papa.parse<Record<string, string>>(
      docsCsv.replace(/^\uFEFF/, '').trim(),
      { header: true, skipEmptyLines: true },
    );
    expect(parsedDocs.errors).toHaveLength(0);
    expect(parsedDocs.meta.fields).toEqual([...DOCUMENTS_HEADERS]);
    expect(parsedDocs.meta.fields).toHaveLength(18);
    expect(parsedDocs.data).toHaveLength(caseB.documents.length);
    expect(parsedDocs.data[0].notes).toBe("'=SUM(A1:A5)");

    const parsedStock = Papa.parse<Record<string, string>>(
      stockCsv.replace(/^\uFEFF/, '').trim(),
      { header: true, skipEmptyLines: true },
    );
    expect(parsedStock.errors).toHaveLength(0);
    expect(parsedStock.meta.fields).toEqual([...STOCK_LEDGER_HEADERS]);
    expect(parsedStock.meta.fields).toHaveLength(8);
    expect(parsedStock.data).toHaveLength(caseB.stockLedger.length);
  });
});
