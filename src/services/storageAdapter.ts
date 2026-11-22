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
  ): Promise<void>;
  saveDraftDocument(doc: BusinessDocument): Promise<BusinessDocument>;
  submitDocument(docId: string): Promise<void>;
  markDocumentPaid(docId: string, paidDate: string): Promise<void>;
  cancelDocument(docId: string, cancelDate: string): Promise<void>;
  addLedgerEntry(entry: LedgerEntry): Promise<LedgerEntry>;
  deleteLedgerEntry(entryId: string): Promise<void>;
  importCustomers(customers: Customer[]): Promise<number>;
  importItems(items: Item[]): Promise<number>;
  importLedger(entries: LedgerEntry[]): Promise<number>;
  replaceWithSeed(seed: SoloNexDataset): Promise<SoloNexDataset>;
}
