import { describe, expect, it } from 'vitest';
import { createCaseASeed } from '../src/seed';
import {
  filterDocuments,
  filterLedgerEntries,
} from '../src/domain/searchFilters';

describe('Document & Ledger Search/Date Filters', () => {
  it('filters documents by tab, search query (doc_id, customer, item, notes, internal_notes), and date range', () => {
    const seed = createCaseASeed();
    const docs = seed.documents.map((d, i) =>
      i === 0 ? { ...d, internal_notes: 'VIP secret tag 999' } : d,
    );

    // Search by internal_notes
    const byInternal = filterDocuments(docs, {
      tab: 'ALL',
      searchQuery: 'secret tag 999',
      dateFrom: '',
      dateTo: '',
    });
    expect(byInternal).toHaveLength(1);
    expect(byInternal[0].doc_id).toBe(docs[0].doc_id);

    // Search by doc_id case-insensitive + tab filter
    const targetDoc = docs.find((d) => d.doc_type === 'INV')!;
    const byId = filterDocuments(docs, {
      tab: 'INV',
      searchQuery: targetDoc.doc_id.toLowerCase(),
      dateFrom: '',
      dateTo: '',
    });
    expect(byId).toHaveLength(1);
    expect(byId[0].doc_id).toBe(targetDoc.doc_id);

    // Search by line item name
    const firstItemName = targetDoc.items[0].item_name.slice(0, 8);
    const byItem = filterDocuments(docs, {
      tab: 'ALL',
      searchQuery: firstItemName,
      dateFrom: '',
      dateTo: '',
    });
    expect(byItem.some((d) => d.doc_id === targetDoc.doc_id)).toBe(true);

    // Filter by dateFrom & dateTo range
    const dated = filterDocuments(docs, {
      tab: 'ALL',
      searchQuery: '',
      dateFrom: targetDoc.date,
      dateTo: targetDoc.date,
    });
    expect(dated.length).toBeGreaterThan(0);
    expect(dated.every((d) => d.date === targetDoc.date)).toBe(true);

    // Empty when outside date range
    const none = filterDocuments(docs, {
      tab: 'ALL',
      searchQuery: '',
      dateFrom: '2099-01-01',
      dateTo: '2099-12-31',
    });
    expect(none).toHaveLength(0);
  });

  it('filters ledger entries by type, vendor/tax invoice/cert no/category search, and date range', () => {
    const seed = createCaseASeed();
    const ledger = [
      ...seed.ledger,
      {
        entry_id: 'LED-EXP-TEST-99',
        date: '2027-02-15',
        type: 'EXPENSE' as const,
        category: 'ค่าจ้างฟรีแลนซ์เสริม',
        doc_ref: 'TIV-8888',
        customer_id: '',
        description: 'จ้างออกแบบ UI',
        amount: 5000,
        wht_amount: 150,
        status: 'Paid' as const,
        note: 'โอนแล้ว',
        vendor_name: 'สมชาย ฟรีแลนซ์',
        tax_invoice_no: 'TIV-8888',
        wht_cert_no: '50TW-202702-001',
      },
    ];

    const byVendor = filterLedgerEntries(ledger, {
      type: 'EXPENSE',
      searchQuery: 'สมชาย',
      dateFrom: '',
      dateTo: '',
    });
    expect(byVendor).toHaveLength(1);
    expect(byVendor[0].entry_id).toBe('LED-EXP-TEST-99');

    const byTaxInv = filterLedgerEntries(ledger, {
      type: 'ALL',
      searchQuery: 'tiv-8888',
      dateFrom: '',
      dateTo: '',
    });
    expect(byTaxInv).toHaveLength(1);

    const byCert = filterLedgerEntries(ledger, {
      type: 'EXPENSE',
      searchQuery: '50TW-202702-001',
      dateFrom: '2027-02-01',
      dateTo: '2027-02-28',
    });
    expect(byCert).toHaveLength(1);
  });
});
