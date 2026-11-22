import {
  planDocumentCancellation,
  planDocumentSubmission,
  planMarkAsPaid,
  planStockAdjustment,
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
      JSON.stringify(data),
    );
  }

  async loadAll(): Promise<SoloNexDataset> {
    return this.read();
  }

  async saveSettings(settings: ShopSettings): Promise<ShopSettings> {
    const data = this.read();
    const updated = { ...settings, updatedAt: new Date().toISOString() };
    this.write({ ...data, settings: updated });
    return updated;
  }

  async upsertCustomer(customer: Customer): Promise<Customer> {
    const data = this.read();
    const idx = data.customers.findIndex(
      (c) => c.customer_id === customer.customer_id,
    );
    const customers =
      idx >= 0
        ? data.customers.map((c, i) => (i === idx ? customer : c))
        : [...data.customers, customer];
    this.write({ ...data, customers });
    return customer;
  }

  async deleteCustomer(customerId: string): Promise<void> {
    const data = this.read();
    this.write({
      ...data,
      customers: data.customers.filter((c) => c.customer_id !== customerId),
    });
  }

  async upsertItem(item: Item): Promise<Item> {
    const data = this.read();
    const idx = data.items.findIndex((it) => it.item_id === item.item_id);
    const items =
      idx >= 0
        ? data.items.map((it, i) => (i === idx ? item : it))
        : [...data.items, item];
    this.write({ ...data, items });
    return item;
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
  ): Promise<void> {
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
    );
    const items = data.items.map((it) =>
      it.item_id === itemId ? plan.updatedItem : it,
    );
    this.write({
      ...data,
      items,
      stockLedger: [...data.stockLedger, plan.stockMove],
    });
  }

  async saveDraftDocument(doc: BusinessDocument): Promise<BusinessDocument> {
    const data = this.read();
    const idx = data.documents.findIndex((d) => d.doc_id === doc.doc_id);
    if (idx >= 0 && data.documents[idx].status !== 'Draft') {
      throw new Error(
        `เอกสาร ${doc.doc_id} ถูก Submit แล้ว ไม่สามารถแก้ไขได้โดยตรง (หลักความถูกต้องทางบัญชี)`,
      );
    }
    const documents =
      idx >= 0
        ? data.documents.map((d, i) => (i === idx ? doc : d))
        : [doc, ...data.documents];
    this.write({ ...data, documents });
    return doc;
  }

  async submitDocument(docId: string): Promise<void> {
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
  }

  async markDocumentPaid(docId: string, paidDate: string): Promise<void> {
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
  }

  async cancelDocument(docId: string, cancelDate: string): Promise<void> {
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
  }

  async addLedgerEntry(entry: LedgerEntry): Promise<LedgerEntry> {
    const data = this.read();
    const idx = data.ledger.findIndex((e) => e.entry_id === entry.entry_id);
    const ledger =
      idx >= 0
        ? data.ledger.map((e, i) => (i === idx ? entry : e))
        : [...data.ledger, entry];
    this.write({ ...data, ledger });
    return entry;
  }

  async deleteLedgerEntry(entryId: string): Promise<void> {
    const data = this.read();
    this.write({
      ...data,
      ledger: data.ledger.filter((e) => e.entry_id !== entryId),
    });
  }

  async importCustomers(incoming: Customer[]): Promise<number> {
    const data = this.read();
    const map = new Map(data.customers.map((c) => [c.customer_id, c]));
    for (const row of incoming) {
      map.set(row.customer_id, row);
    }
    this.write({ ...data, customers: Array.from(map.values()) });
    return incoming.length;
  }

  async importItems(incoming: Item[]): Promise<number> {
    const data = this.read();
    const map = new Map(data.items.map((it) => [it.item_id, it]));
    for (const row of incoming) {
      map.set(row.item_id, row);
    }
    this.write({ ...data, items: Array.from(map.values()) });
    return incoming.length;
  }

  async importLedger(incoming: LedgerEntry[]): Promise<number> {
    const data = this.read();
    const map = new Map(data.ledger.map((e) => [e.entry_id, e]));
    for (const row of incoming) {
      map.set(row.entry_id, row);
    }
    this.write({ ...data, ledger: Array.from(map.values()) });
    return incoming.length;
  }

  async replaceWithSeed(seed: SoloNexDataset): Promise<SoloNexDataset> {
    this.write(seed);
    return seed;
  }
}
