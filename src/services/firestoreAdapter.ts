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
  assertSafeDocId,
  mergeImportedItems,
  planCashSale,
  planCreditNote,
  planDocumentCancellation,
  planDocumentSubmission,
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

function createDefaultLiveSettings(): ShopSettings {
  const { demoAsOfDate: _omit, ...base } = createCaseASeed().settings;
  return {
    ...base,
    shopName: 'ร้านของฉัน (SoloNexOS Live)',
    ownerName: 'เจ้าของกิจการ',
    updatedAt: new Date().toISOString(),
  };
}

function randomNonce(): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${rand}`.toUpperCase();
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function sanitizeSettingsForFirestore(
  settings: ShopSettings,
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    shopName: settings.shopName || 'SoloNexOS Shop',
    ownerName: settings.ownerName || '',
    businessMode: settings.businessMode === 'retail' ? 'retail' : 'service',
    taxId: settings.taxId || '',
    address: settings.address || '',
    phone: settings.phone || '',
    defaultWhtRate: Math.max(0, Number(settings.defaultWhtRate) || 0),
    vatRegistered: Boolean(settings.vatRegistered),
    isTrainingMode: Boolean(settings.isTrainingMode),
    branchCode: settings.branchCode || '00000',
    bankName: settings.bankName || '',
    bankAccountNo: settings.bankAccountNo || '',
    bankAccountName: settings.bankAccountName || '',
    promptPayId: settings.promptPayId || '',
    updatedAt: settings.updatedAt || new Date().toISOString(),
  };
  if (settings.teamMembers && settings.teamMembers.length > 0) {
    out.teamMembers = stripUndefined(settings.teamMembers);
  }
  if (settings.orgWorkspaceId?.trim()) {
    out.orgWorkspaceId = settings.orgWorkspaceId.trim();
  }
  if (settings.demoAsOfDate) {
    out.demoAsOfDate = settings.demoAsOfDate;
  }
  return stripUndefined(out);
}

export class FirestoreAdapter implements StorageAdapter {
  private readonly db: Firestore;
  private readonly uid: string;
  private readonly orgId?: string;

  constructor(db: Firestore, uid: string, orgId?: string) {
    this.db = db;
    this.uid = uid;
    const trimmedOrg = (orgId ?? '').trim();
    this.orgId = trimmedOrg
      ? assertSafeDocId(trimmedOrg, 'Organization Workspace ID')
      : undefined;
  }

  private userDoc(subcol: string, id: string, label = subcol) {
    const safeId = assertSafeDocId(id, label);
    return this.orgId
      ? doc(this.db, 'orgs', this.orgId, subcol, safeId)
      : doc(this.db, 'users', this.uid, subcol, safeId);
  }

  private userCol(subcol: string) {
    return this.orgId
      ? collection(this.db, 'orgs', this.orgId, subcol)
      : collection(this.db, 'users', this.uid, subcol);
  }

  private cleanSettings(settings: ShopSettings): Record<string, unknown> {
    return sanitizeSettingsForFirestore(settings);
  }

  async loadAll(): Promise<SoloNexDataset> {
    const [settingsSnap, custSnap, itemsSnap, docsSnap, ledgerSnap, stkSnap] =
      await Promise.all([
        getDoc(this.userDoc('settings', 'profile', 'setting')),
        getDocs(this.userCol('customers')),
        getDocs(this.userCol('items')),
        getDocs(this.userCol('documents')),
        getDocs(this.userCol('ledger')),
        getDocs(this.userCol('stock_ledger')),
      ]);

    const settings: ShopSettings = settingsSnap.exists()
      ? (settingsSnap.data() as ShopSettings)
      : createDefaultLiveSettings();

    const documents = docsSnap.docs
      .map((d) => d.data() as BusinessDocument)
      .sort((a, b) =>
        b.date.localeCompare(a.date) || b.doc_id.localeCompare(a.doc_id),
      );

    const ledger = ledgerSnap.docs
      .map((d) => d.data() as LedgerEntry)
      .sort((a, b) =>
        b.date.localeCompare(a.date) || b.entry_id.localeCompare(a.entry_id),
      );

    const stockLedger = stkSnap.docs
      .map((d) => d.data() as StockLedgerEntry)
      .sort((a, b) =>
        a.date.localeCompare(b.date) || a.move_id.localeCompare(b.move_id),
      );

    return {
      settings,
      customers: custSnap.docs
        .map((d) => d.data() as Customer)
        .sort((a, b) => a.customer_id.localeCompare(b.customer_id)),
      items: itemsSnap.docs
        .map((d) => d.data() as Item)
        .sort((a, b) => a.item_id.localeCompare(b.item_id)),
      documents,
      ledger,
      stockLedger,
    };
  }

  async saveSettings(settings: ShopSettings): Promise<ShopSettings> {
    const updated: ShopSettings = stripUndefined({
      ...settings,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(
      this.userDoc('settings', 'profile', 'setting'),
      this.cleanSettings(updated),
    );
    return updated;
  }

  async upsertCustomer(customer: Customer): Promise<Customer> {
    const safeId = assertSafeDocId(customer.customer_id, 'รหัสลูกค้า');
    const clean = stripUndefined({ ...customer, customer_id: safeId });
    await setDoc(this.userDoc('customers', safeId, 'รหัสลูกค้า'), clean);
    return clean;
  }

  async deleteCustomer(customerId: string): Promise<void> {
    await deleteDoc(this.userDoc('customers', customerId, 'รหัสลูกค้า'));
  }

  async upsertItem(item: Item): Promise<Item> {
    const safeId = assertSafeDocId(item.item_id, 'รหัสสินค้า/บริการ');
    const clean = stripUndefined({ ...item, item_id: safeId });
    await setDoc(this.userDoc('items', safeId, 'รหัสสินค้า/บริการ'), clean);
    return clean;
  }

  async deleteItem(itemId: string): Promise<void> {
    await deleteDoc(this.userDoc('items', itemId, 'รหัสสินค้า/บริการ'));
  }

  async adjustStock(
    itemId: string,
    direction: StockDirection,
    qty: number,
    date: string,
    note: string,
    purchaseExpense?: StockPurchaseExpenseInput,
  ): Promise<StockAdjustmentPlan> {
    return runTransaction(this.db, async (transaction) => {
      const itemRef = this.userDoc('items', itemId, 'รหัสสินค้า/บริการ');
      const itemSnap = await transaction.get(itemRef);
      if (!itemSnap.exists()) {
        throw new Error(`ไม่พบรหัสสินค้า ${itemId} บน Cloud Firestore`);
      }
      const item = itemSnap.data() as Item;
      const plan = planStockAdjustment(
        item,
        direction,
        qty,
        date,
        [],
        note,
        [],
        purchaseExpense,
      );
      const nonce = randomNonce();
      const uniqueMove: StockLedgerEntry = stripUndefined({
        ...plan.stockMove,
        move_id: `STK-ADJ-${nonce}`,
      });
      const updatedItem = stripUndefined(plan.updatedItem);
      transaction.set(itemRef, updatedItem);
      transaction.set(
        this.userDoc('stock_ledger', uniqueMove.move_id, 'Move ID'),
        uniqueMove,
      );
      if (plan.ledgerEntry) {
        const uniqueLedgerEntry: LedgerEntry = stripUndefined({
          ...plan.ledgerEntry,
          entry_id: `LED-STK-${nonce}`,
          doc_ref: purchaseExpense?.taxInvoiceNo?.trim() || uniqueMove.move_id,
        });
        transaction.set(
          this.userDoc('ledger', uniqueLedgerEntry.entry_id, 'รหัสรายการบัญชี'),
          uniqueLedgerEntry,
        );
        return {
          updatedItem,
          stockMove: uniqueMove,
          ledgerEntry: uniqueLedgerEntry,
        };
      }
      return { updatedItem, stockMove: uniqueMove };
    });
  }

  async saveDraftDocument(
    docData: BusinessDocument,
  ): Promise<BusinessDocument> {
    const safeId = assertSafeDocId(docData.doc_id, 'เลขที่เอกสาร');
    const cleanDoc = stripUndefined({ ...docData, doc_id: safeId });
    const ref = this.userDoc('documents', safeId, 'เลขที่เอกสาร');

    await runTransaction(this.db, async (transaction) => {
      const existing = await transaction.get(ref);
      if (
        existing.exists() &&
        (existing.data() as BusinessDocument).status !== 'Draft'
      ) {
        throw new Error(
          `เอกสาร ${safeId} ถูก Submit แล้ว ไม่สามารถแก้ไขย้อนหลังได้`,
        );
      }
      transaction.set(ref, cleanDoc);
    });
    return cleanDoc;
  }

  async deleteDraftDocument(docId: string): Promise<void> {
    const ref = this.userDoc('documents', docId, 'เลขที่เอกสาร');
    await runTransaction(this.db, async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as BusinessDocument;
      if (existing.status !== 'Draft') {
        throw new Error(
          `ลบได้เฉพาะเอกสารฉบับร่าง (Draft) เท่านั้น (${docId} เป็น ${existing.status})`,
        );
      }
      transaction.delete(ref);
    });
  }

  /**
   * Client-side Spark-safe atomic transaction:
   * Strictly performs ALL transaction.get() calls BEFORE any writes.
   */
  async submitDocument(docId: string): Promise<SubmissionPlan> {
    return runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', docId, 'เลขที่เอกสาร');
      const docSnap = await transaction.get(docRef);
      if (!docSnap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = docSnap.data() as BusinessDocument;

      const distinctItemIds = Array.from(
        new Set(liveDoc.items.map((l) => l.item_id)),
      );
      const itemSnaps = await Promise.all(
        distinctItemIds.map((id) =>
          transaction.get(this.userDoc('items', id, 'รหัสสินค้า/บริการ')),
        ),
      );
      const liveItems: Item[] = itemSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Item);

      const plan = planDocumentSubmission(liveDoc, liveItems, [], []);
      const nonce = randomNonce();

      const updatedDoc = stripUndefined(plan.updatedDoc);
      const updatedItems = plan.updatedItems.map((it) => stripUndefined(it));
      const stockMoves = plan.stockMoves.map((move, idx) =>
        stripUndefined({
          ...move,
          move_id: `STK-${liveDoc.doc_id}-${nonce}-${idx + 1}`,
        }),
      );
      const ledgerEntry = plan.ledgerEntry
        ? stripUndefined({
            ...plan.ledgerEntry,
            entry_id: `LED-${liveDoc.doc_id}-${nonce}`,
          })
        : null;

      transaction.set(docRef, updatedDoc);
      for (const updatedItem of updatedItems) {
        transaction.set(
          this.userDoc('items', updatedItem.item_id, 'รหัสสินค้า/บริการ'),
          updatedItem,
        );
      }
      for (const move of stockMoves) {
        transaction.set(
          this.userDoc('stock_ledger', move.move_id, 'Move ID'),
          move,
        );
      }
      if (ledgerEntry) {
        transaction.set(
          this.userDoc('ledger', ledgerEntry.entry_id, 'รหัสรายการบัญชี'),
          ledgerEntry,
        );
      }

      return { updatedDoc, updatedItems, stockMoves, ledgerEntry };
    });
  }

  async cashSaleDocument(
    docData: BusinessDocument,
    input: CashSaleInput,
  ): Promise<CashSalePlan> {
    const safeId = assertSafeDocId(docData.doc_id, 'เลขที่เอกสาร');
    const cleanDraft = stripUndefined({
      ...docData,
      doc_id: safeId,
      status: 'Draft' as const,
    });

    return runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', safeId, 'เลขที่เอกสาร');
      const distinctItemIds = Array.from(
        new Set(cleanDraft.items.map((l) => l.item_id)),
      );
      const [docSnap, ...itemSnaps] = await Promise.all([
        transaction.get(docRef),
        ...distinctItemIds.map((id) =>
          transaction.get(this.userDoc('items', id, 'รหัสสินค้า/บริการ')),
        ),
      ]);
      if (
        docSnap.exists() &&
        (docSnap.data() as BusinessDocument).status !== 'Draft'
      ) {
        const currentStatus = (docSnap.data() as BusinessDocument).status;
        throw new Error(
          `เอกสาร ${safeId} อยู่ในสถานะ ${currentStatus} ไม่สามารถบันทึกขายสดซ้ำได้`,
        );
      }

      const liveItems: Item[] = itemSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Item);

      const plan = planCashSale(cleanDraft, liveItems, [], [], input);
      const nonce = randomNonce();

      const updatedDoc = stripUndefined(plan.updatedDoc);
      const updatedItems = plan.updatedItems.map((it) => stripUndefined(it));
      const stockMoves = plan.stockMoves.map((move, idx) =>
        stripUndefined({
          ...move,
          move_id: `STK-${safeId}-${nonce}-${idx + 1}`,
        }),
      );
      const ledgerEntry = stripUndefined({
        ...plan.ledgerEntry,
        entry_id: `LED-${safeId}-${nonce}`,
      });

      transaction.set(docRef, updatedDoc);
      for (const updatedItem of updatedItems) {
        transaction.set(
          this.userDoc('items', updatedItem.item_id, 'รหัสสินค้า/บริการ'),
          updatedItem,
        );
      }
      for (const move of stockMoves) {
        transaction.set(
          this.userDoc('stock_ledger', move.move_id, 'Move ID'),
          move,
        );
      }
      transaction.set(
        this.userDoc('ledger', ledgerEntry.entry_id, 'รหัสรายการบัญชี'),
        ledgerEntry,
      );

      return { updatedDoc, updatedItems, stockMoves, ledgerEntry };
    });
  }

  async markDocumentPaid(
    docId: string,
    paidDate: string,
  ): Promise<MarkPaidPlan> {
    const ledgerQuery = query(
      this.userCol('ledger'),
      where('doc_ref', '==', docId),
    );
    const matchedLedgerSnap = await getDocs(ledgerQuery);
    const candidateLedgerIds = matchedLedgerSnap.docs.map((d) => d.id);

    return runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', docId, 'เลขที่เอกสาร');
      const [docSnap, ...ledgerSnaps] = await Promise.all([
        transaction.get(docRef),
        ...candidateLedgerIds.map((id) =>
          transaction.get(this.userDoc('ledger', id, 'รหัสรายการบัญชี')),
        ),
      ]);
      if (!docSnap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = docSnap.data() as BusinessDocument;
      const liveLedgerEntries = ledgerSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as LedgerEntry);

      const plan = planMarkAsPaid(liveDoc, liveLedgerEntries, paidDate);
      const updatedDoc = stripUndefined(plan.updatedDoc);
      const updatedLedgerEntries = plan.updatedLedgerEntries.map((e) =>
        stripUndefined(e),
      );

      transaction.set(docRef, updatedDoc);
      for (const updatedEntry of updatedLedgerEntries) {
        transaction.set(
          this.userDoc('ledger', updatedEntry.entry_id, 'รหัสรายการบัญชี'),
          updatedEntry,
        );
      }
      return { updatedDoc, updatedLedgerEntries };
    });
  }

  async recordPayment(
    docId: string,
    input: RecordPaymentInput,
  ): Promise<RecordPaymentPlan> {
    const ledgerQuery = query(
      this.userCol('ledger'),
      where('doc_ref', '==', docId),
    );
    const matchedLedgerSnap = await getDocs(ledgerQuery);
    const candidateLedgerIds = matchedLedgerSnap.docs.map((d) => d.id);

    return runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', docId, 'เลขที่เอกสาร');
      const [docSnap, ...ledgerSnaps] = await Promise.all([
        transaction.get(docRef),
        ...candidateLedgerIds.map((id) =>
          transaction.get(this.userDoc('ledger', id, 'รหัสรายการบัญชี')),
        ),
      ]);
      if (!docSnap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = docSnap.data() as BusinessDocument;
      const liveLedgerEntries = ledgerSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as LedgerEntry);

      const plan = planRecordPayment(liveDoc, liveLedgerEntries, [], input);
      const nonce = randomNonce();

      const updatedDoc = stripUndefined(plan.updatedDoc);
      const updatedLedgerEntries = plan.updatedLedgerEntries.map((e) =>
        stripUndefined(e),
      );
      const newLedgerEntries = plan.newLedgerEntries.map((e, idx) =>
        stripUndefined({
          ...e,
          entry_id: `LED-PAY-${liveDoc.doc_id}-${nonce}-${idx + 1}`,
        }),
      );

      transaction.set(docRef, updatedDoc);
      for (const updatedEntry of updatedLedgerEntries) {
        transaction.set(
          this.userDoc('ledger', updatedEntry.entry_id, 'รหัสรายการบัญชี'),
          updatedEntry,
        );
      }
      for (const newEntry of newLedgerEntries) {
        transaction.set(
          this.userDoc('ledger', newEntry.entry_id, 'รหัสรายการบัญชี'),
          newEntry,
        );
      }
      return { updatedDoc, updatedLedgerEntries, newLedgerEntries };
    });
  }

  async issueCreditNote(
    originalDocId: string,
    input: IssueCreditNoteInput,
  ): Promise<CreditNotePlan> {
    return runTransaction(this.db, async (transaction) => {
      const origRef = this.userDoc('documents', originalDocId, 'เลขที่เอกสาร');
      const origSnap = await transaction.get(origRef);
      if (!origSnap.exists()) {
        throw new Error(`ไม่พบใบแจ้งหนี้อ้างอิง ${originalDocId}`);
      }
      const liveOrigDoc = origSnap.data() as BusinessDocument;

      const distinctItemIds = Array.from(
        new Set(liveOrigDoc.items.map((l) => l.item_id)),
      );
      const itemSnaps = await Promise.all(
        distinctItemIds.map((id) =>
          transaction.get(this.userDoc('items', id, 'รหัสสินค้า/บริการ')),
        ),
      );
      const liveItems = itemSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Item);

      const plan = planCreditNote(liveOrigDoc, liveItems, [], [], [], input);
      const nonce = randomNonce();
      const uniqueCnId = `CN-${liveOrigDoc.doc_id}-${nonce}`;

      const creditNoteDoc = stripUndefined({
        ...plan.creditNoteDoc,
        doc_id: uniqueCnId,
      });
      const restoredItems = plan.restoredItems.map((it) => stripUndefined(it));
      const stockMoves = plan.stockMoves.map((move, idx) =>
        stripUndefined({
          ...move,
          move_id: `STK-CN-${uniqueCnId}-${idx + 1}`,
          doc_ref: uniqueCnId,
        }),
      );
      const ledgerEntry = stripUndefined({
        ...plan.ledgerEntry,
        entry_id: `LED-${uniqueCnId}`,
        doc_ref: uniqueCnId,
      });

      transaction.set(
        this.userDoc('documents', creditNoteDoc.doc_id, 'เลขที่ใบลดหนี้'),
        creditNoteDoc,
      );
      for (const restored of restoredItems) {
        transaction.set(
          this.userDoc('items', restored.item_id, 'รหัสสินค้า/บริการ'),
          restored,
        );
      }
      for (const move of stockMoves) {
        transaction.set(
          this.userDoc('stock_ledger', move.move_id, 'Move ID'),
          move,
        );
      }
      transaction.set(
        this.userDoc('ledger', ledgerEntry.entry_id, 'รหัสรายการบัญชี'),
        ledgerEntry,
      );

      return { creditNoteDoc, restoredItems, stockMoves, ledgerEntry };
    });
  }

  async updateWhtCertStatus(
    docId: string,
    received: boolean,
    certNo?: string,
  ): Promise<BusinessDocument> {
    return runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', docId, 'เลขที่เอกสาร');
      const snap = await transaction.get(docRef);
      if (!snap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = snap.data() as BusinessDocument;
      if (liveDoc.doc_type !== 'INV') {
        throw new Error('ติดตามใบหัก ณ ที่จ่าย 50 ทวิ ได้เฉพาะเอกสาร INV เท่านั้น');
      }
      const updated = stripUndefined({
        ...liveDoc,
        wht_cert_received: received,
        wht_cert_no: received ? certNo?.trim() || undefined : undefined,
      });
      transaction.set(docRef, updated);
      return updated;
    });
  }

  async cancelDocument(
    docId: string,
    cancelDate: string,
  ): Promise<CancelPlan> {
    const ledgerQuery = query(
      this.userCol('ledger'),
      where('doc_ref', '==', docId),
    );
    const matchedLedgerSnap = await getDocs(ledgerQuery);
    const candidateLedgerIds = matchedLedgerSnap.docs.map((d) => d.id);

    return runTransaction(this.db, async (transaction) => {
      const docRef = this.userDoc('documents', docId, 'เลขที่เอกสาร');
      const [docSnap, ...ledgerSnaps] = await Promise.all([
        transaction.get(docRef),
        ...candidateLedgerIds.map((id) =>
          transaction.get(this.userDoc('ledger', id, 'รหัสรายการบัญชี')),
        ),
      ]);
      if (!docSnap.exists()) {
        throw new Error(`ไม่พบเอกสาร ${docId}`);
      }
      const liveDoc = docSnap.data() as BusinessDocument;
      const distinctItemIds = Array.from(
        new Set(liveDoc.items.map((l) => l.item_id)),
      );
      const itemSnaps = await Promise.all(
        distinctItemIds.map((id) =>
          transaction.get(this.userDoc('items', id, 'รหัสสินค้า/บริการ')),
        ),
      );
      const liveItems = itemSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Item);
      const liveLedgerEntries = ledgerSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as LedgerEntry);

      const plan = planDocumentCancellation(
        liveDoc,
        liveItems,
        liveLedgerEntries,
        [],
        cancelDate,
      );
      const nonce = randomNonce();

      const updatedDoc = stripUndefined(plan.updatedDoc);
      const restoredItems = plan.restoredItems.map((it) => stripUndefined(it));
      const compensatingStockMoves = plan.compensatingStockMoves.map(
        (move, idx) =>
          stripUndefined({
            ...move,
            move_id: `STK-REV-${liveDoc.doc_id}-${nonce}-${idx + 1}`,
          }),
      );

      transaction.set(docRef, updatedDoc);
      for (const restored of restoredItems) {
        transaction.set(
          this.userDoc('items', restored.item_id, 'รหัสสินค้า/บริการ'),
          restored,
        );
      }
      for (const move of compensatingStockMoves) {
        transaction.set(
          this.userDoc('stock_ledger', move.move_id, 'Move ID'),
          move,
        );
      }
      for (const entryId of plan.reversedLedgerIds) {
        transaction.delete(this.userDoc('ledger', entryId, 'รหัสรายการบัญชี'));
      }

      return {
        updatedDoc,
        restoredItems,
        compensatingStockMoves,
        reversedLedgerIds: plan.reversedLedgerIds,
      };
    });
  }

  async addLedgerEntry(entry: LedgerEntry): Promise<LedgerEntry> {
    const safeId = assertSafeDocId(entry.entry_id, 'รหัสรายการบัญชี');
    const clean = stripUndefined({ ...entry, entry_id: safeId });
    await setDoc(this.userDoc('ledger', safeId, 'รหัสรายการบัญชี'), clean);
    return clean;
  }

  async deleteLedgerEntry(entryId: string): Promise<void> {
    await deleteDoc(this.userDoc('ledger', entryId, 'รหัสรายการบัญชี'));
  }

  private async batchWriteRecords<T>(
    subcol: string,
    rows: T[],
    getId: (row: T) => string,
  ): Promise<void> {
    for (const chunk of chunkArray(rows, 400)) {
      const batch = writeBatch(this.db);
      for (const row of chunk) {
        const clean = stripUndefined(row);
        batch.set(
          this.userDoc(subcol, getId(clean), subcol),
          clean as unknown as Record<string, unknown>,
        );
      }
      await batch.commit();
    }
  }

  async importCustomers(customers: Customer[]): Promise<Customer[]> {
    const clean = customers.map((c) =>
      stripUndefined({
        ...c,
        customer_id: assertSafeDocId(c.customer_id, 'รหัสลูกค้า'),
      }),
    );
    await this.batchWriteRecords('customers', clean, (c) => c.customer_id);
    return clean;
  }

  async importItems(incoming: Item[]): Promise<Item[]> {
    const cleanIncoming = incoming.map((it) =>
      stripUndefined({
        ...it,
        item_id: assertSafeDocId(it.item_id, 'รหัสสินค้า/บริการ'),
      }),
    );
    // Read existing items so `current_stock` and `opening_stock` of existing SKUs are NOT overwritten!
    const existingSnap = await getDocs(this.userCol('items'));
    const existingItems = existingSnap.docs.map((d) => d.data() as Item);
    const { upsertedItems } = mergeImportedItems(existingItems, cleanIncoming);
    await this.batchWriteRecords('items', upsertedItems, (it) => it.item_id);
    return upsertedItems;
  }

  async importLedger(entries: LedgerEntry[]): Promise<LedgerEntry[]> {
    const clean = entries.map((e) =>
      stripUndefined({
        ...e,
        entry_id: assertSafeDocId(e.entry_id, 'รหัสรายการบัญชี'),
      }),
    );
    await this.batchWriteRecords('ledger', clean, (e) => e.entry_id);
    return clean;
  }

  async replaceWithSeed(seed: SoloNexDataset): Promise<SoloNexDataset> {
    const cleanSeed = stripUndefined(seed);
    // Write settings first so firestore.rules sees isTrainingMode == true before deleting seeded non-Draft docs
    await setDoc(
      this.userDoc('settings', 'profile', 'setting'),
      this.cleanSettings(cleanSeed.settings),
    );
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

    await this.batchWriteRecords(
      'customers',
      cleanSeed.customers,
      (c) => c.customer_id,
    );
    await this.batchWriteRecords('items', cleanSeed.items, (it) => it.item_id);
    await this.batchWriteRecords(
      'documents',
      cleanSeed.documents,
      (d) => d.doc_id,
    );
    await this.batchWriteRecords('ledger', cleanSeed.ledger, (e) => e.entry_id);
    await this.batchWriteRecords(
      'stock_ledger',
      cleanSeed.stockLedger,
      (m) => m.move_id,
    );
    return cleanSeed;
  }
}
