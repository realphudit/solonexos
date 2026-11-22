import Papa from 'papaparse';
import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import {
  planCreditNote,
  planRecordPayment,
  recalculateDocumentTotals,
} from '../src/domain/documentLifecycle';
import {
  buildErpNextImportBundle,
  createErpNextZipBytes,
  defaultErpNextConfig,
} from '../src/domain/erpnextExporter';

function parseCsvObjects(csvText: string): Record<string, string>[] {
  const parsed = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
  });
  expect(parsed.errors).toHaveLength(0);
  return parsed.data;
}

describe('ERPNext v15 Multi-File Migration Bundle Exporter', () => {
  it('generates clean Cutover Bundle (00..06) preserving Thai UOMs, Item stock=0 invariant & live balances', () => {
    const caseB = createCaseBSeed();
    const config = defaultErpNextConfig(caseB);
    expect(config.mode).toBe('cutover');
    expect(config.companyAbbr).toBe('ISAN');

    const files = buildErpNextImportBundle(caseB, config);
    expect(files.map((f) => f.filename)).toEqual([
      '00_IMPORT_GUIDE.txt',
      '01_uom.csv',
      '02_customer.csv',
      '03_contact.csv',
      '04_item.csv',
      '05_stock_reconciliation.csv',
      '06_sales_invoice.csv',
    ]);

    const uoms = parseCsvObjects(files[1].csv).map((r) => r.uom_name);
    expect(uoms).toEqual(
      expect.arrayContaining(['กล่อง', 'กระปุก', 'ซอง', 'ถุง', 'เซ็ต']),
    );

    const customers = parseCsvObjects(files[2].csv);
    expect(customers).toHaveLength(6);
    for (const c of customers) {
      expect(['Company', 'Individual']).toContain(c.customer_type);
      expect(c.default_currency).toBe('THB');
    }

    const contacts = parseCsvObjects(files[3].csv);
    expect(contacts.length).toBeGreaterThan(0);
    expect(contacts.every((c) => c['links.link_doctype'] === 'Customer')).toBe(
      true,
    );

    // Item master must ALWAYS have opening_stock=0 (imported cleanly via Stock Reconciliation)
    const items = parseCsvObjects(files[4].csv);
    expect(items).toHaveLength(6);
    expect(items.every((it) => it.opening_stock === '0')).toBe(true);
    const sku02Seed = caseB.items.find((it) => it.item_id === 'SKU-02')!;
    const sku02Item = items.find((it) => it.item_code === 'SKU-02')!;
    expect(sku02Item['reorder_levels.warehouse_reorder_level']).toBe(
      String(sku02Seed.reorder_point),
    );
    expect(sku02Seed.reorder_point).toBe(40);

    // Cutover Stock Reconciliation uses current_stock (e.g. SKU-02 = 30, SKU-04 = 20)
    const reconRows = parseCsvObjects(files[5].csv);
    expect(reconRows[0].purpose).toBe('Opening Stock');
    expect(reconRows[0].posting_date).toBe(config.cutoverDate);
    const sku02Recon = reconRows.find((r) => r['items.item_code'] === 'SKU-02')!;
    expect(sku02Recon['items.qty']).toBe('30');

    // Cutover Sales Invoice includes ONLY open AR invoices (Submitted/Partial) with is_opening=Yes, update_stock=0
    const sinvRows = parseCsvObjects(files[6].csv);
    const invoiceNames = sinvRows.map((r) => r.name).filter(Boolean);
    expect(invoiceNames).toEqual(['ORD-B2701-09']);
    const parentRows = sinvRows.filter((r) => r.name);
    expect(parentRows.every((r) => r.is_opening === 'Yes')).toBe(true);
    expect(parentRows.every((r) => r.update_stock === '0')).toBe(true);
  });

  it('generates balanced Replay Bundle (00..08) with WHT Payment Entries, Credit Notes, opening_stock & zero synthetic JE double-counting', () => {
    const caseA = createCaseASeed();
    // Apply a 50% partial payment on INV-A2701-05 and a Credit Note on INV-A2701-01
    const inv05 = caseA.documents.find((d) => d.doc_id === 'INV-A2701-05')!;
    const payPlan = planRecordPayment(
      inv05,
      caseA.ledger,
      caseA.ledger.map((e) => e.entry_id),
      {
        amountGross: Math.round(inv05.gross_amount / 2),
        date: '2027-01-31',
        method: 'PromptPay QR',
        note: 'งวดมัดจำ',
      },
    );
    const inv01 = caseA.documents.find((d) => d.doc_id === 'INV-A2701-01')!;
    const cnPlan = planCreditNote(
      inv01,
      caseA.items,
      caseA.documents.map((d) => d.doc_id),
      caseA.stockLedger.map((m) => m.move_id),
      [
        ...caseA.ledger.map((e) => e.entry_id),
        ...payPlan.newLedgerEntries.map((e) => e.entry_id),
      ],
      {
        date: '2027-01-31',
        amountGross: 2000,
        reason: 'ลดค่าบริการพิเศษ',
        restockItems: false,
      },
    );

    const mutatedA = {
      ...caseA,
      documents: [
        ...caseA.documents.map((d) =>
          d.doc_id === 'INV-A2701-05' ? payPlan.updatedDoc : d,
        ),
        cnPlan.creditNoteDoc,
      ],
      ledger: [
        ...caseA.ledger.map(
          (e) =>
            payPlan.updatedLedgerEntries.find((u) => u.entry_id === e.entry_id) ??
            e,
        ),
        ...payPlan.newLedgerEntries,
        cnPlan.ledgerEntry,
        // Inject synthetic CSV summary row that MUST be skipped by JE exporter
        {
          entry_id: 'LED-SYNTH-TEST',
          date: '2027-01-31',
          type: 'EXPENSE' as const,
          category: 'ต้นทุนสินค้า',
          doc_ref: 'COGS-TEST',
          customer_id: '',
          description: 'Synthetic test row',
          amount: 99999,
          wht_amount: 0,
          status: 'Paid' as const,
          note: 'skip me',
        },
      ],
    };

    const replayConfig = {
      ...defaultErpNextConfig(mutatedA),
      mode: 'replay' as const,
    };
    const filesA = buildErpNextImportBundle(mutatedA, replayConfig);
    expect(filesA.map((f) => f.filename)).toEqual([
      '00_IMPORT_GUIDE.txt',
      '01_uom.csv',
      '02_customer.csv',
      '03_contact.csv',
      '04_item.csv',
      '05_stock_reconciliation.csv',
      '06_sales_invoice.csv',
      '07_payment_entry.csv',
      '08_journal_entry_opex.csv',
    ]);

    // Check Credit Note exported as Sales Invoice Return
    const sinvA = parseCsvObjects(filesA[6].csv);
    const cnRow = sinvA.find((r) => r.name === cnPlan.creditNoteDoc.doc_id)!;
    expect(cnRow).toBeDefined();
    expect(cnRow.is_return).toBe('1');
    expect(cnRow.return_against).toBe('INV-A2701-01');
    expect(Number(cnRow['items.qty'])).toBeLessThan(0);

    // Check Payment Entries: paid_amount + deduction === allocated_amount for every row (incl. WHT & Partial)
    const peRows = parseCsvObjects(filesA[7].csv);
    expect(peRows.some((p) => p.reference_no === 'INV-A2701-05')).toBe(true);
    for (const p of peRows) {
      const paid = Number(p.paid_amount);
      const deduction = Number(p['deductions.amount'] || 0);
      const allocated = Number(p['references.allocated_amount']);
      expect(paid + deduction).toBeCloseTo(allocated, 2);
    }

    // Check Journal Entries: Debit === Credit === 24,900 Case A OpEx (CN- & synthetic rows excluded)
    const jeRows = parseCsvObjects(filesA[8].csv);
    const totalDebit = jeRows.reduce(
      (s, r) => s + Number(r['accounts.debit_in_account_currency'] || 0),
      0,
    );
    const totalCredit = jeRows.reduce(
      (s, r) => s + Number(r['accounts.credit_in_account_currency'] || 0),
      0,
    );
    expect(totalDebit).toBeCloseTo(24900, 2);
    expect(totalCredit).toBeCloseTo(24900, 2);

    // Also test Retail Replay Stock Reconciliation uses opening_stock (140) dated 1 day before first INV
    const caseB = createCaseBSeed();
    const filesB = buildErpNextImportBundle(caseB, {
      ...defaultErpNextConfig(caseB),
      mode: 'replay',
    });
    const reconB = parseCsvObjects(filesB[5].csv);
    const firstInvDate = caseB.documents
      .filter((d) => d.doc_type === 'INV')
      .map((d) => d.date)
      .sort()[0];
    const expectedReconDate = new Date(
      new Date(`${firstInvDate}T00:00:00Z`).getTime() - 86400000,
    )
      .toISOString()
      .slice(0, 10);
    expect(reconB[0].posting_date).toBe(expectedReconDate);
    expect(
      reconB.find((r) => r['items.item_code'] === 'SKU-02')?.['items.qty'],
    ).toBe('140');

    // Verify 1-click ZIP archive packages all bundle files cleanly
    const zipBytes = createErpNextZipBytes(filesB);
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'
    const unzipped = unzipSync(zipBytes);
    expect(Object.keys(unzipped).sort()).toEqual(
      filesB.map((f) => f.filename).sort(),
    );
    expect(strFromU8(unzipped['00_IMPORT_GUIDE.txt'])).toContain(
      'SoloNexOS -> ERPNext v15 Data Import Guide',
    );
  });

  it('exports VAT 7% Sales Invoice taxes.* rows and balances WHT + VAT Payment Entry allocations', () => {
    const caseA = createCaseASeed();
    const vatInv = recalculateDocumentTotals({
      doc_id: 'INV-VAT-777',
      doc_type: 'INV',
      date: '2027-01-30',
      due_date: '2027-02-06',
      customer_id: 'CUST-A01',
      customer_name: caseA.customers[0].name,
      items: [
        {
          item_id: 'SRV-01',
          item_name: 'ที่ปรึกษาระบบ ERP',
          qty: 1,
          unit_price: 10000,
          cost_price: 0,
          line_total: 10000,
        },
      ],
      vat_rate: 0.07,
      wht_rate: 0.03,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Paid',
      paid_date: '2027-01-31',
      stock_deducted: false,
    });

    const ds = {
      ...caseA,
      documents: [...caseA.documents, vatInv],
    };
    const config = {
      ...defaultErpNextConfig(ds),
      mode: 'replay' as const,
    };
    const files = buildErpNextImportBundle(ds, config);
    const sinvRows = parseCsvObjects(files[6].csv);
    const vatRow = sinvRows.find((r) => r.name === 'INV-VAT-777')!;
    expect(vatRow['taxes.charge_type']).toBe('On Net Total');
    expect(vatRow['taxes.account_head']).toBe(config.outputVatAccount);
    expect(vatRow['taxes.rate']).toBe('7.00');

    const peRows = parseCsvObjects(files[7].csv);
    const peVat = peRows.find((r) => r.reference_no === 'INV-VAT-777')!;
    expect(Number(peVat.paid_amount)).toBe(10400);
    expect(Number(peVat['deductions.amount'])).toBe(300);
    expect(Number(peVat['references.allocated_amount'])).toBe(10700);
  });
});
