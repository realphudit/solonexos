import type {
  CancelPlan,
  CashSaleInput,
  CashSalePlan,
  CreditNotePlan,
  IssueCreditNoteInput,
  MarkPaidPlan,
  RecordPaymentInput,
  RecordPaymentPlan,
  StockAdjustmentPlan,
  StockPurchaseExpenseInput,
  SubmissionPlan,
} from '../domain/documentLifecycle';
import type {
  BusinessDocument,
  Customer,
  Item,
  LedgerEntry,
  ShopSettings,
  SoloNexDataset,
  StockDirection,
} from '../types/solonexos';

export interface StorageAdapter {
  loadAll(): Promise<SoloNexDataset>;
  saveSettings(settings: ShopSettings): Promise<ShopSettings>;
  upsertCustomer(customer: Customer): Promise<Customer>;
  deleteCustomer(customerId: string): Promise<void>;
  upsertItem(item: Item): Promise<Item>;
  deleteItem(itemId: string): Promise<void>;
  adjustStock(
    itemId: string,
    direction: StockDirection,
    qty: number,
    date: string,
    note: string,
    purchaseExpense?: StockPurchaseExpenseInput,
  ): Promise<StockAdjustmentPlan>;
  saveDraftDocument(doc: BusinessDocument): Promise<BusinessDocument>;
  deleteDraftDocument(docId: string): Promise<void>;
  submitDocument(docId: string): Promise<SubmissionPlan>;
  cashSaleDocument(
    doc: BusinessDocument,
    input: CashSaleInput,
  ): Promise<CashSalePlan>;
  markDocumentPaid(docId: string, paidDate: string): Promise<MarkPaidPlan>;
  recordPayment(
    docId: string,
    input: RecordPaymentInput,
  ): Promise<RecordPaymentPlan>;
  issueCreditNote(
    originalDocId: string,
    input: IssueCreditNoteInput,
  ): Promise<CreditNotePlan>;
  updateWhtCertStatus(
    docId: string,
    received: boolean,
    certNo?: string,
  ): Promise<BusinessDocument>;
  cancelDocument(docId: string, cancelDate: string): Promise<CancelPlan>;
  addLedgerEntry(entry: LedgerEntry): Promise<LedgerEntry>;
  deleteLedgerEntry(entryId: string): Promise<void>;
  importCustomers(customers: Customer[]): Promise<Customer[]>;
  importItems(items: Item[]): Promise<Item[]>;
  importLedger(entries: LedgerEntry[]): Promise<LedgerEntry[]>;
  replaceWithSeed(seed: SoloNexDataset): Promise<SoloNexDataset>;
}
