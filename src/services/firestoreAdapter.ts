import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  planDocumentCancellation,
  planDocumentSubmission,
  planMarkAsPaid,
  planStockAdjustment,
} from '../domain/documentLifecycle';
import { createCaseASeed } from '../seed/caseA';
import type {
  BusinessDocument,
  Customer,
  Item,
  LedgerEntry,
  ShopSettings,
  SoloNexDataset,
  StockDirection,
  StockLedgerEntry,
} from '../types/solonexos';
import type { StorageAdapter } from './storageAdapter';

const DEFAULT_LIVE_SETTINGS: ShopSettings = {
  ...createCaseASeed().settings,
  shopName: 'ร้านของฉัน (SoloNexOS Live)',
  ownerName: 'เจ้าของกิจการ',
  demoAsOfDate: undefined,
};

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export class FirestoreAdapter implements StorageAdapter {
  private readonly db: Firestore;
  private readonly uid: string;

  constructor(db: Firestore, uid: string) {
    this.db = db;
    this.uid = uid;
  }

  private userDoc(subcol: string, id: string) {
    return doc(this.db, 'users', this.uid, subcol, id);
  }

  private userCol(subcol: string) {
    return collection(this.db, 'users', this.uid, subcol);
  }

  private cleanSettings(settings: ShopSettings): Record<string, unknown> {
    const out: Record<string, unknown> = {
      shopName: settings.shopName || 'SoloNexOS Shop',
      ownerName: settings.ownerName || '',
      businessMode: settings.businessMode === 'retail' ? 'retail' : 'service',
      taxId: settings.taxId || '',
      address: settings.address || '',
      phone: settings.phone || '',
      defaultWhtRate: Math.max(0, Number(settings.defaultWhtRate) || 0),
      vatRegistered: Boolean(settings.vatRegistered),
      updatedAt: settings.updatedAt || new Date().toISOString(),
    };
    if (settings.demoAsOfDate) {
      out.demoAsOfDate = settings.demoAsOfDate;
    }
    return out;
  }

  async loadAll(): Promise<SoloNexDataset> {
    const [settingsSnap, custSnap, itemsSnap, docsSnap, ledgerSnap, stkSnap] =
      await Promise.all([
        getDoc(this.userDoc('settings', 'profile')),
        getDocs(this.userCol('customers')),
        getDocs(this.userCol('items')),
        getDocs(this.userCol('documents')),
        getDocs(this.userCol('ledger')),
        getDocs(this.userCol('stock_ledger')),
      ]);

    const settings: ShopSettings = settingsSnap.exists()
      ? (settingsSnap.data() as ShopSettings)
      : { ...DEFAULT_LIVE_SETTINGS, updatedAt: new Date().toISOString() };

    return {
      settings,
      customers: custSnap.docs.map((d) => d.data() as Customer),
      items: itemsSnap.docs.map((d) => d.data() as Item),
      documents: docsSnap.docs.map((d) => d.data() as BusinessDocument),
      ledger: ledgerSnap.docs.map((d) => d.data() as LedgerEntry),
      stockLedger: stkSnap.docs.map((d) => d.data() as StockLedgerEntry),
    };
  }

  async saveSettings(settings: ShopSettings): Promise<ShopSettings> {
    const updated: ShopSettings = {
      ...settings,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(this.userDoc('settings', 'profile'), this.cleanSettings(updated));
    return updated;
  }

  async upsertCustomer(customer: Customer): Promise<Customer> {
    await setDoc(this.userDoc('customers', customer.customer_id), customer);
    return customer;
  }

  async deleteCustomer(customerId: string): Promise<void> {
    await deleteDoc(this.userDoc('customers', customerId));
  }

  async upsertItem(item: Item): Promise<Item> {
    await setDoc(this.userDoc('items', item.item_id), item);
    return item;
  }

  async deleteItem(itemId: string): Promise<void> {
    await deleteDoc(this.userDoc('items', itemId));
  }

  async adjustStock(
    itemId: string,
    direction: StockDirection,
    qty: number,
    date: string,
    note: string,
  ): Promise<void> {
    await runTransaction(this.db, async (transaction) => {
      const itemRef = this.userDoc('items', itemId);
      const itemSnap = await transaction.get(itemRef);
      if (!itemSnap.exists()) {
        throw new Error(`ไม่พบรหัสสินค้า ${itemId} บน Cloud Firestore`);
      }
      const item = itemSnap.data() as Item;
      const plan = planStockAdjustment(item, direction, qty, date, [], note);
      const uniqueMove: StockLedgerEntry = {
        ...plan.stockMove,
        move_id: `STK-ADJ-${Date.now().toString(36).toUpperCase()}`,
      };
      transaction.set(itemRef, plan.updatedItem);
      transaction.set(
        this.userDoc('stock_ledger', uniqueMove.move_id),
        uniqueMove,
      );
    });
  }

  async saveDraftDocument(docData: BusinessDocument): Promise<BusinessDocument> {
    const ref = this.userDoc('documents', docData.doc_id);
    const existing = await getDoc(ref);
    if (existing.exists() && (existing.data() as BusinessDocument).status !== 'Draft') {
      throw new Error(
        `เอกสาร ${docData.doc_id} ถูก Submit แล้ว ไม่สามารถแก้ไขย้อนหลังได้`,
      );
    }
    await setDoc(ref, docData);
    return docData;
  }

  /**
   * Client-side Spark-safe atomic transaction:
   * Strictly performs ALL transaction.get() calls BEFORE any writes.
   */
  async submitDocument(docId: string): Promise<void> {
    await runTransaction(this.db, async (transaction) => {
      // 1. READS FIRST: document + all distinct line items
      const docRef = this.userDoc('documents', docId);
      const docSnap = await transaction.get(docRef);
      if (!docSnap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = docSnap.data() as BusinessDocument;

      const distinctItemIds = Array.from(
        new Set(liveDoc.items.map((l) => l.item_id)),
      );
      const itemSnaps = await Promise.all(
        distinctItemIds.map((id) => transaction.get(this.userDoc('items', id))),
      );
      const liveItems: Item[] = itemSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Item);

      // 2. VALIDATE & COMPUTE PLAN (Oversell Guard throws before any write)
      const plan = planDocumentSubmission(liveDoc, liveItems, [], []);
      const uniqueNonce = Date.now().toString(36).toUpperCase();

      // 3. ALL WRITES AFTER READS
      transaction.set(docRef, plan.updatedDoc);
      for (const updatedItem of plan.updatedItems) {
        transaction.set(this.userDoc('items', updatedItem.item_id), updatedItem);
      }
      plan.stockMoves.forEach((move, idx) => {
        const uniqueMove: StockLedgerEntry = {
          ...move,
          move_id: `STK-${liveDoc.doc_id}-${uniqueNonce}-${idx + 1}`,
        };
        transaction.set(
          this.userDoc('stock_ledger', uniqueMove.move_id),
          uniqueMove,
        );
      });
      if (plan.ledgerEntry) {
        const uniqueLedger: LedgerEntry = {
          ...plan.ledgerEntry,
          entry_id: `LED-${liveDoc.doc_id}-${uniqueNonce}`,
        };
        transaction.set(
          this.userDoc('ledger', uniqueLedger.entry_id),
          uniqueLedger,
        );
      }
    });
  }

  async markDocumentPaid(docId: string, paidDate: string): Promise<void> {
    const ledgerQuery = query(
      this.userCol('ledger'),
      where('doc_ref', '==', docId),
    );
    const matchedLedgerSnap = await getDocs(ledgerQuery);
    const matchingEntries = matchedLedgerSnap.docs.map(
      (d) => d.data() as LedgerEntry,
    );

    await runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', docId);
      const docSnap = await transaction.get(docRef);
      if (!docSnap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = docSnap.data() as BusinessDocument;
      const plan = planMarkAsPaid(liveDoc, matchingEntries, paidDate);

      transaction.set(docRef, plan.updatedDoc);
      for (const updatedEntry of plan.updatedLedgerEntries) {
        transaction.set(
          this.userDoc('ledger', updatedEntry.entry_id),
          updatedEntry,
        );
      }
    });
  }

  async cancelDocument(docId: string, cancelDate: string): Promise<void> {
    const ledgerQuery = query(
      this.userCol('ledger'),
      where('doc_ref', '==', docId),
    );
    const matchedLedgerSnap = await getDocs(ledgerQuery);
    const matchingEntries = matchedLedgerSnap.docs.map(
      (d) => d.data() as LedgerEntry,
    );

    await runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', docId);
      const docSnap = await transaction.get(docRef);
      if (!docSnap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = docSnap.data() as BusinessDocument;
      const distinctItemIds = Array.from(
        new Set(liveDoc.items.map((l) => l.item_id)),
      );
      const itemSnaps = await Promise.all(
        distinctItemIds.map((id) => transaction.get(this.userDoc('items', id))),
      );
      const liveItems = itemSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Item);

      const plan = planDocumentCancellation(
        liveDoc,
        liveItems,
        matchingEntries,
        [],
        cancelDate,
      );
      const uniqueNonce = Date.now().toString(36).toUpperCase();

      transaction.set(docRef, plan.updatedDoc);
      for (const restored of plan.restoredItems) {
        transaction.set(this.userDoc('items', restored.item_id), restored);
      }
      plan.compensatingStockMoves.forEach((move, idx) => {
        const uniqueMove: StockLedgerEntry = {
          ...move,
          move_id: `STK-REV-${liveDoc.doc_id}-${uniqueNonce}-${idx + 1}`,
        };
        transaction.set(
          this.userDoc('stock_ledger', uniqueMove.move_id),
          uniqueMove,
        );
      });
      for (const entryId of plan.reversedLedgerIds) {
        transaction.delete(this.userDoc('ledger', entryId));
      }
    });
  }

  async addLedgerEntry(entry: LedgerEntry): Promise<LedgerEntry> {
    await setDoc(this.userDoc('ledger', entry.entry_id), entry);
    return entry;
  }

  async deleteLedgerEntry(entryId: string): Promise<void> {
    await deleteDoc(this.userDoc('ledger', entryId));
  }

  private async batchWriteRecords<T>(
    subcol: string,
    rows: T[],
    getId: (row: T) => string,
  ): Promise<number> {
    for (const chunk of chunkArray(rows, 400)) {
      const batch = writeBatch(this.db);
      for (const row of chunk) {
        batch.set(
          this.userDoc(subcol, getId(row)),
          row as unknown as Record<string, unknown>,
        );
      }
      await batch.commit();
    }
    return rows.length;
  }

  async importCustomers(customers: Customer[]): Promise<number> {
    return this.batchWriteRecords('customers', customers, (c) => c.customer_id);
  }

  async importItems(items: Item[]): Promise<number> {
    return this.batchWriteRecords('items', items, (it) => it.item_id);
  }

  async importLedger(entries: LedgerEntry[]): Promise<number> {
    return this.batchWriteRecords('ledger', entries, (e) => e.entry_id);
  }

  async replaceWithSeed(seed: SoloNexDataset): Promise<SoloNexDataset> {
    // Delete existing documents cleanly (owner permission is allowed by firestore.rules)
    const subcols = [
      'customers',
      'items',
      'documents',
      'ledger',
      'stock_ledger',
    ] as const;
    for (const subcol of subcols) {
      const snap = await getDocs(this.userCol(subcol));
      for (const chunk of chunkArray(snap.docs, 400)) {
        const batch = writeBatch(this.db);
        for (const d of chunk) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
    }

    await setDoc(
      this.userDoc('settings', 'profile'),
      this.cleanSettings(seed.settings),
    );
    await this.batchWriteRecords(
      'customers',
      seed.customers,
      (c) => c.customer_id,
    );
    await this.batchWriteRecords('items', seed.items, (it) => it.item_id);
    await this.batchWriteRecords(
      'documents',
      seed.documents,
      (d) => d.doc_id,
    );
    await this.batchWriteRecords('ledger', seed.ledger, (e) => e.entry_id);
    await this.batchWriteRecords(
      'stock_ledger',
      seed.stockLedger,
      (m) => m.move_id,
    );
    return seed;
  }
}
