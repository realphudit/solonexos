import {
  assertSafeDocId,
  mergeImportedItems,
  planCreditNote,
  planDocumentCancellation,
  planDocumentSubmission,
  planCashSale,
  planMarkAsPaid,
  planRecordPayment,
  planStockAdjustment,
  stripUndefined,
  type CancelPlan,
  type CashSaleInput,
  type CashSalePlan,
  type CreditNotePlan,
  type IssueCreditNoteInput,
  type MarkPaidPlan,
  type RecordPaymentInput,
  type RecordPaymentPlan,
  type StockAdjustmentPlan,
  type StockPurchaseExpenseInput,
  type SubmissionPlan,
} from '../domain/documentLifecycle';
import { getSeedDataset } from '../seed';
import type {
  BusinessDocument,
  Customer,
  DemoCaseKey,
  Item,
  LedgerEntry,
  ShopSettings,
  SoloNexDataset,
  StockDirection,
} from '../types/solonexos';
import type { StorageAdapter } from './storageAdapter';

function storageKeyForCase(caseKey: DemoCaseKey): string {
  return `solonexos_demo_${caseKey}_v1`;
}

export class LocalStorageAdapter implements StorageAdapter {
  private readonly caseKey: DemoCaseKey;

  constructor(caseKey: DemoCaseKey) {
    this.caseKey = caseKey;
  }

  private read(): SoloNexDataset {
    const key = storageKeyForCase(this.caseKey);
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const seed = getSeedDataset(this.caseKey);
      this.write(seed);
      return seed;
    }
    try {
      const parsed = JSON.parse(raw) as SoloNexDataset;
      if (!parsed || !parsed.settings || !Array.isArray(parsed.documents)) {
        throw new Error('Invalid local dataset');
      }
      return parsed;
    } catch {
      const seed = getSeedDataset(this.caseKey);
      this.write(seed);
      return seed;
    }
  }

  private write(data: SoloNexDataset): void {
    window.localStorage.setItem(
      storageKeyForCase(this.caseKey),
      JSON.stringify(stripUndefined(data)),
    );
  }

  async loadAll(): Promise<SoloNexDataset> {
    return this.read();
  }

  async saveSettings(settings: ShopSettings): Promise<ShopSettings> {
    const data = this.read();
    const updated = stripUndefined({
      ...settings,
      updatedAt: new Date().toISOString(),
    });
    this.write({ ...data, settings: updated });
    return updated;
  }

  async upsertCustomer(customer: Customer): Promise<Customer> {
    const safeId = assertSafeDocId(customer.customer_id, 'รหัสลูกค้า');
    const normalized = stripUndefined({ ...customer, customer_id: safeId });
    const data = this.read();
    const idx = data.customers.findIndex((c) => c.customer_id === safeId);
    const customers =
      idx >= 0
        ? data.customers.map((c, i) => (i === idx ? normalized : c))
        : [...data.customers, normalized];
    this.write({ ...data, customers });
    return normalized;
  }

  async deleteCustomer(customerId: string): Promise<void> {
    const data = this.read();
    this.write({
      ...data,
      customers: data.customers.filter((c) => c.customer_id !== customerId),
    });
  }

  async upsertItem(item: Item): Promise<Item> {
    const safeId = assertSafeDocId(item.item_id, 'รหัสสินค้า/บริการ');
    const normalized = stripUndefined({ ...item, item_id: safeId });
    const data = this.read();
    const idx = data.items.findIndex((it) => it.item_id === safeId);
    const items =
      idx >= 0
        ? data.items.map((it, i) => (i === idx ? normalized : it))
        : [...data.items, normalized];
    this.write({ ...data, items });
    return normalized;
  }

  async deleteItem(itemId: string): Promise<void> {
    const data = this.read();
    this.write({
      ...data,
      items: data.items.filter((it) => it.item_id !== itemId),
    });
  }

  async adjustStock(
    itemId: string,
    direction: StockDirection,
    qty: number,
    date: string,
    note: string,
    purchaseExpense?: StockPurchaseExpenseInput,
  ): Promise<StockAdjustmentPlan> {
    const data = this.read();
    const item = data.items.find((it) => it.item_id === itemId);
    if (!item) {
      throw new Error(`ไม่พบสินค้า ${itemId}`);
    }
    const plan = planStockAdjustment(
      item,
      direction,
      qty,
      date,
      data.stockLedger.map((m) => m.move_id),
      note,
      data.ledger.map((l) => l.entry_id),
      purchaseExpense,
    );
    const items = data.items.map((it) =>
      it.item_id === itemId ? plan.updatedItem : it,
    );
    this.write({
      ...data,
      items,
      stockLedger: [...data.stockLedger, plan.stockMove],
      ledger: plan.ledgerEntry ? [...data.ledger, plan.ledgerEntry] : data.ledger,
    });
    return plan;
  }

  async saveDraftDocument(doc: BusinessDocument): Promise<BusinessDocument> {
    const safeId = assertSafeDocId(doc.doc_id, 'เลขที่เอกสาร');
    const normalized = stripUndefined({ ...doc, doc_id: safeId });
    const data = this.read();
    const idx = data.documents.findIndex((d) => d.doc_id === safeId);
    if (idx >= 0 && data.documents[idx].status !== 'Draft') {
      throw new Error(
        `เอกสาร ${safeId} ถูก Submit แล้ว ไม่สามารถแก้ไขได้โดยตรง (หลักความถูกต้องทางบัญชี)`,
      );
    }
    const documents =
      idx >= 0
        ? data.documents.map((d, i) => (i === idx ? normalized : d))
        : [normalized, ...data.documents];
    this.write({ ...data, documents });
    return normalized;
  }

  async deleteDraftDocument(docId: string): Promise<void> {
    const data = this.read();
    const target = data.documents.find((d) => d.doc_id === docId);
    if (!target) return;
    if (target.status !== 'Draft') {
      throw new Error(`ลบได้เฉพาะเอกสารฉบับร่าง (Draft) เท่านั้น (${docId} เป็น ${target.status})`);
    }
    this.write({
      ...data,
      documents: data.documents.filter((d) => d.doc_id !== docId),
    });
  }

  async submitDocument(docId: string): Promise<SubmissionPlan> {
    const data = this.read();
    const target = data.documents.find((d) => d.doc_id === docId);
    if (!target) {
      throw new Error(`ไม่พบเอกสาร ${docId}`);
    }
    const plan = planDocumentSubmission(
      target,
      data.items,
      data.stockLedger.map((m) => m.move_id),
      data.ledger.map((l) => l.entry_id),
    );
    const updatedItemMap = new Map(
      plan.updatedItems.map((it) => [it.item_id, it]),
    );
    const items = data.items.map((it) => updatedItemMap.get(it.item_id) ?? it);
    const documents = data.documents.map((d) =>
      d.doc_id === docId ? plan.updatedDoc : d,
    );
    const ledger = plan.ledgerEntry
      ? [...data.ledger, plan.ledgerEntry]
      : data.ledger;
    const stockLedger = [...data.stockLedger, ...plan.stockMoves];
    this.write({ ...data, items, documents, ledger, stockLedger });
    return plan;
  }

  async cashSaleDocument(
    docData: BusinessDocument,
    input: CashSaleInput,
  ): Promise<CashSalePlan> {
    const safeId = assertSafeDocId(docData.doc_id, 'เลขที่เอกสาร');
    const data = this.read();
    const existingIdx = data.documents.findIndex((d) => d.doc_id === safeId);
    if (existingIdx >= 0 && data.documents[existingIdx].status !== 'Draft') {
      throw new Error(
        `เอกสาร ${safeId} อยู่ในสถานะ ${data.documents[existingIdx].status} ไม่สามารถบันทึกขายสดซ้ำได้`,
      );
    }

    const cleanDraft = stripUndefined({
      ...docData,
      doc_id: safeId,
      status: 'Draft' as const,
    });
    const plan = planCashSale(
      cleanDraft,
      data.items,
      data.stockLedger.map((m) => m.move_id),
      data.ledger.map((l) => l.entry_id),
      input,
    );

    const updatedItemMap = new Map(
      plan.updatedItems.map((it) => [it.item_id, it]),
    );
    const items = data.items.map((it) => updatedItemMap.get(it.item_id) ?? it);
    const documents =
      existingIdx >= 0
        ? data.documents.map((d, i) => (i === existingIdx ? plan.updatedDoc : d))
        : [plan.updatedDoc, ...data.documents];
    const ledger = [...data.ledger, plan.ledgerEntry];
    const stockLedger = [...data.stockLedger, ...plan.stockMoves];
    this.write({ ...data, items, documents, ledger, stockLedger });
    return plan;
  }

  async markDocumentPaid(docId: string, paidDate: string): Promise<MarkPaidPlan> {
    const data = this.read();
    const target = data.documents.find((d) => d.doc_id === docId);
    if (!target) {
      throw new Error(`ไม่พบเอกสาร ${docId}`);
    }
    const plan = planMarkAsPaid(target, data.ledger, paidDate);
    const updatedLedgerMap = new Map(
      plan.updatedLedgerEntries.map((l) => [l.entry_id, l]),
    );
    this.write({
      ...data,
      documents: data.documents.map((d) =>
        d.doc_id === docId ? plan.updatedDoc : d,
      ),
      ledger: data.ledger.map((l) => updatedLedgerMap.get(l.entry_id) ?? l),
    });
    return plan;
  }

  async recordPayment(
    docId: string,
    input: RecordPaymentInput,
  ): Promise<RecordPaymentPlan> {
    const data = this.read();
    const target = data.documents.find((d) => d.doc_id === docId);
    if (!target) {
      throw new Error(`ไม่พบเอกสาร ${docId}`);
    }
    const plan = planRecordPayment(
      target,
      data.ledger,
      data.ledger.map((l) => l.entry_id),
      input,
    );
    const updatedLedgerMap = new Map(
      plan.updatedLedgerEntries.map((l) => [l.entry_id, l]),
    );
    this.write({
      ...data,
      documents: data.documents.map((d) =>
        d.doc_id === docId ? plan.updatedDoc : d,
      ),
      ledger: [
        ...data.ledger.map((l) => updatedLedgerMap.get(l.entry_id) ?? l),
        ...plan.newLedgerEntries,
      ],
    });
    return plan;
  }

  async issueCreditNote(
    originalDocId: string,
    input: IssueCreditNoteInput,
  ): Promise<CreditNotePlan> {
    const data = this.read();
    const orig = data.documents.find((d) => d.doc_id === originalDocId);
    if (!orig) {
      throw new Error(`ไม่พบใบแจ้งหนี้อ้างอิง ${originalDocId}`);
    }
    const plan = planCreditNote(
      orig,
      data.items,
      data.documents.map((d) => d.doc_id),
      data.stockLedger.map((m) => m.move_id),
      data.ledger.map((l) => l.entry_id),
      input,
    );
    const restoredMap = new Map(
      plan.restoredItems.map((it) => [it.item_id, it]),
    );
    this.write({
      ...data,
      items: data.items.map((it) => restoredMap.get(it.item_id) ?? it),
      documents: [plan.creditNoteDoc, ...data.documents],
      ledger: [plan.ledgerEntry, ...data.ledger],
      stockLedger: [...data.stockLedger, ...plan.stockMoves],
    });
    return plan;
  }

  async updateWhtCertStatus(
    docId: string,
    received: boolean,
    certNo?: string,
  ): Promise<BusinessDocument> {
    const data = this.read();
    const target = data.documents.find((d) => d.doc_id === docId);
    if (!target) {
      throw new Error(`ไม่พบเอกสาร ${docId}`);
    }
    if (target.doc_type !== 'INV') {
      throw new Error('ติดตามใบหัก ณ ที่จ่าย 50 ทวิ ได้เฉพาะเอกสาร INV เท่านั้น');
    }
    const updated = stripUndefined({
      ...target,
      wht_cert_received: received,
      wht_cert_no: received ? certNo?.trim() || undefined : undefined,
    });
    this.write({
      ...data,
      documents: data.documents.map((d) => (d.doc_id === docId ? updated : d)),
    });
    return updated;
  }

  async cancelDocument(docId: string, cancelDate: string): Promise<CancelPlan> {
    const data = this.read();
    const target = data.documents.find((d) => d.doc_id === docId);
    if (!target) {
      throw new Error(`ไม่พบเอกสาร ${docId}`);
    }
    const plan = planDocumentCancellation(
      target,
      data.items,
      data.ledger,
      data.stockLedger.map((m) => m.move_id),
      cancelDate,
    );
    const restoredMap = new Map(
      plan.restoredItems.map((it) => [it.item_id, it]),
    );
    const reversedSet = new Set(plan.reversedLedgerIds);
    this.write({
      ...data,
      items: data.items.map((it) => restoredMap.get(it.item_id) ?? it),
      documents: data.documents.map((d) =>
        d.doc_id === docId ? plan.updatedDoc : d,
      ),
      ledger: data.ledger.filter((l) => !reversedSet.has(l.entry_id)),
      stockLedger: [...data.stockLedger, ...plan.compensatingStockMoves],
    });
    return plan;
  }

  async addLedgerEntry(entry: LedgerEntry): Promise<LedgerEntry> {
    const safeId = assertSafeDocId(entry.entry_id, 'รหัสรายการบัญชี');
    const normalized = stripUndefined({ ...entry, entry_id: safeId });
    const data = this.read();
    const idx = data.ledger.findIndex((e) => e.entry_id === safeId);
    const ledger =
      idx >= 0
        ? data.ledger.map((e, i) => (i === idx ? normalized : e))
        : [...data.ledger, normalized];
    this.write({ ...data, ledger });
    return normalized;
  }

  async deleteLedgerEntry(entryId: string): Promise<void> {
    const data = this.read();
    this.write({
      ...data,
      ledger: data.ledger.filter((e) => e.entry_id !== entryId),
    });
  }

  async importCustomers(incoming: Customer[]): Promise<Customer[]> {
    const data = this.read();
    const map = new Map(data.customers.map((c) => [c.customer_id, c]));
    const cleanIncoming: Customer[] = [];
    for (const row of incoming) {
      const safeId = assertSafeDocId(row.customer_id, 'รหัสลูกค้า');
      const normalized = stripUndefined({ ...row, customer_id: safeId });
      map.set(safeId, normalized);
      cleanIncoming.push(normalized);
    }
    this.write({ ...data, customers: Array.from(map.values()) });
    return cleanIncoming;
  }

  async importItems(incoming: Item[]): Promise<Item[]> {
    const data = this.read();
    const cleanIncoming = incoming.map((row) =>
      stripUndefined({
        ...row,
        item_id: assertSafeDocId(row.item_id, 'รหัสสินค้า/บริการ'),
      }),
    );
    const { mergedAll, upsertedItems } = mergeImportedItems(
      data.items,
      cleanIncoming,
    );
    this.write({ ...data, items: mergedAll });
    return upsertedItems;
  }

  async importLedger(incoming: LedgerEntry[]): Promise<LedgerEntry[]> {
    const data = this.read();
    const map = new Map(data.ledger.map((e) => [e.entry_id, e]));
    const cleanIncoming: LedgerEntry[] = [];
    for (const row of incoming) {
      const safeId = assertSafeDocId(row.entry_id, 'รหัสรายการบัญชี');
      const normalized = stripUndefined({ ...row, entry_id: safeId });
      map.set(safeId, normalized);
      cleanIncoming.push(normalized);
    }
    this.write({ ...data, ledger: Array.from(map.values()) });
    return cleanIncoming;
  }

  async replaceWithSeed(seed: SoloNexDataset): Promise<SoloNexDataset> {
    const clean = stripUndefined(seed);
    this.write(clean);
    return clean;
  }
}
