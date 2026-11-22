import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  UTF8_BOM,
  exportCustomersCsv,
  exportItemsCsv,
  exportLedgerCsv,
  parseCustomersCsv,
  parseItemsCsv,
  parseLedgerCsv,
} from '../src/domain/csvBridge';
import { createCaseASeed, createCaseBSeed } from '../src/seed';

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

  it('rejects malformed or missing columns with actionable Thai errors', () => {
    expect(() => parseCustomersCsv('customer_id,name\nC01,Test')).toThrow(
      /หัวคอลัมน์ไฟล์ customers\.csv ไม่ตรงมาตรฐาน/,
    );
    expect(() =>
      parseItemsCsv(
        'item_id,name,item_type,unit,selling_price,cost_price,opening_stock,reorder_point\nX1,Test,InvalidType,pcs,100,50,1,1',
      ),
    ).toThrow(/Service หรือ Product/);
  });

  it('exports UTF-8 BOM CSVs and round-trips cleanly back through parsers', () => {
    const caseA = createCaseASeed();
    const caseB = createCaseBSeed();

    const custCsv = exportCustomersCsv(caseA.customers);
    const itemsCsv = exportItemsCsv(caseB.items);
    const ledgerCsv = exportLedgerCsv(caseA.ledger);

    expect(custCsv.startsWith(UTF8_BOM)).toBe(true);
    expect(itemsCsv.startsWith(UTF8_BOM)).toBe(true);
    expect(ledgerCsv.startsWith(UTF8_BOM)).toBe(true);

    expect(parseCustomersCsv(custCsv)).toHaveLength(6);
    expect(parseItemsCsv(itemsCsv)[1].opening_stock).toBe(30); // exported current_stock=30
    expect(parseLedgerCsv(ledgerCsv)).toHaveLength(19);
  });
});
