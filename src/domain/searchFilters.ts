import type {
  BusinessDocument,
  LedgerEntry,
  LedgerType,
} from '../types/solonexos';

export interface DocumentFilterOptions {
  tab: string;
  searchQuery: string;
  dateFrom: string;
  dateTo: string;
}

export interface LedgerFilterOptions {
  type: 'ALL' | LedgerType;
  searchQuery: string;
  dateFrom: string;
  dateTo: string;
}

function matchesTab(doc: BusinessDocument, tab: string): boolean {
  if (tab === 'QT') return doc.doc_type === 'QT';
  if (tab === 'INV') return doc.doc_type === 'INV';
  if (tab === 'CN') return doc.doc_type === 'CN';
  if (tab === 'Draft') return doc.status === 'Draft';
  if (tab === 'Submitted') return doc.status === 'Submitted';
  if (tab === 'Partial') return doc.status === 'Partial';
  if (tab === 'Paid') return doc.status === 'Paid';
  if (tab === 'Cancelled') return doc.status === 'Cancelled';
  return true;
}

function matchesDateRange(ymd: string, dateFrom: string, dateTo: string): boolean {
  if (dateFrom && ymd < dateFrom) return false;
  if (dateTo && ymd > dateTo) return false;
  return true;
}

export function filterDocuments(
  docs: BusinessDocument[],
  opts: DocumentFilterOptions,
): BusinessDocument[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return docs.filter((doc) => {
    if (!matchesTab(doc, opts.tab)) return false;
    if (!matchesDateRange(doc.date, opts.dateFrom, opts.dateTo)) return false;
    if (!q) return true;

    const haystacks = [
      doc.doc_id,
      doc.customer_name,
      doc.customer_id,
      doc.notes ?? '',
      doc.internal_notes ?? '',
      doc.source_inv_id ?? '',
      doc.source_qt_id ?? '',
      ...doc.items.flatMap((line) => [line.item_name, line.item_id]),
    ];
    return haystacks.some((text) => text.toLowerCase().includes(q));
  });
}

export function filterLedgerEntries(
  entries: LedgerEntry[],
  opts: LedgerFilterOptions,
): LedgerEntry[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return entries.filter((entry) => {
    if (opts.type !== 'ALL' && entry.type !== opts.type) return false;
    if (!matchesDateRange(entry.date, opts.dateFrom, opts.dateTo)) return false;
    if (!q) return true;

    const haystacks = [
      entry.entry_id,
      entry.doc_ref,
      entry.category,
      entry.description,
      entry.note,
      entry.vendor_name ?? '',
      entry.tax_invoice_no ?? '',
      entry.wht_cert_no ?? '',
    ];
    return haystacks.some((text) => text.toLowerCase().includes(q));
  });
}
