// Clean-Room ERPNext-inspired Data Types for SoloNexOS (Firebase Spark Plan Free)

export type BusinessMode = 'service' | 'retail';
export type CustomerType = 'B2B' | 'SME' | 'Retail' | 'Platform';
export type ItemType = 'Service' | 'Product';
export type DocType = 'QT' | 'INV' | 'CN';
export type DocStatus = 'Draft' | 'Submitted' | 'Partial' | 'Paid' | 'Cancelled';
export type LedgerType = 'INCOME' | 'EXPENSE';
export type LedgerStatus = 'Paid' | 'Submitted';
export type StockDirection = 'IN' | 'OUT';

export type StorageMode = 'demo' | 'live';
export type DemoCaseKey = 'caseA' | 'caseB';
export interface PeriodFilter {
  type: 'all' | 'year' | 'month';
  value?: string;
}
export type NavPage =
  | 'dashboard'
  | 'customers'
  | 'items'
  | 'documents'
  | 'ledger'
  | 'csv-bridge'
  | 'settings';

export interface ShopSettings {
  shopName: string;
  ownerName: string;
  businessMode: BusinessMode;
  taxId: string;
  address: string;
  phone: string;
  defaultWhtRate: number;
  vatRegistered: boolean;
  updatedAt: string;
  /** Bank & PromptPay receiving info displayed on formal A4 PDF invoices. */
  bankName?: string;
  bankAccountNo?: string;
  bankAccountName?: string;
  promptPayId?: string;
  /** Used in seeded training scenarios (e.g. 2027-01-31) for deterministic overdue evaluation. Undefined in live usage. */
  demoAsOfDate?: string;
}

export interface PaymentRecord {
  payment_id: string;
  date: string;
  amount_gross: number;
  wht_amount: number;
  amount_net: number;
  method: string;
  note?: string;
}

export interface Customer {
  customer_id: string;
  name: string;
  customer_type: CustomerType;
  phone: string;
  email: string;
  province: string;
  tax_id: string;
  notes: string;
}

export interface Item {
  item_id: string;
  name: string;
  item_type: ItemType;
  unit: string;
  selling_price: number;
  cost_price: number;
  opening_stock: number;
  current_stock: number;
  reorder_point: number;
}

export interface DocumentLineItem {
  item_id: string;
  item_name: string;
  qty: number;
  unit_price: number;
  cost_price: number;
  line_total: number;
}

export interface BusinessDocument {
  doc_id: string;
  doc_type: DocType;
  date: string;
  due_date: string;
  customer_id: string;
  customer_name: string;
  items: DocumentLineItem[];
  gross_amount: number;
  wht_rate: number;
  wht_amount: number;
  net_receivable: number;
  gp_fee: number;
  shipping_cost: number;
  ad_spend: number;
  status: DocStatus;
  paid_date: string;
  stock_deducted: boolean;
  notes?: string;
  source_qt_id?: string;
  source_inv_id?: string;
  payments?: PaymentRecord[];
  paid_amount?: number;
  paid_wht_amount?: number;
  paid_net_amount?: number;
}

export interface LedgerEntry {
  entry_id: string;
  date: string;
  type: LedgerType;
  category: string;
  doc_ref: string;
  customer_id: string;
  description: string;
  amount: number;
  wht_amount: number;
  status: LedgerStatus;
  note: string;
}

export interface StockLedgerEntry {
  move_id: string;
  date: string;
  item_id: string;
  doc_ref: string;
  direction: StockDirection;
  qty_change: number;
  balance_after: number;
  note: string;
}

export interface SoloNexDataset {
  settings: ShopSettings;
  customers: Customer[];
  items: Item[];
  documents: BusinessDocument[];
  ledger: LedgerEntry[];
  stockLedger: StockLedgerEntry[];
}

export interface BreakdownBucket {
  label: string;
  amount: number;
}

export interface DashboardMetrics {
  businessMode: BusinessMode;
  asOfDate: string;
  // Document counts
  totalDocuments: number;
  recognizedInvoiceCount: number;
  paidInvoiceCount: number;
  draftInvoiceCount: number;
  quotationCount: number;
  creditNoteCount: number;
  creditNoteTotal: number;
  // Service / Accrual metrics
  recognizedRevenue: number;
  whtTotalRecognized: number;
  cashGrossReceived: number;
  cashWhtDeducted: number;
  cashNetReceived: number;
  accountsReceivableGross: number;
  accountsReceivableNet: number;
  // Retail 5-Layer E-Commerce P&L metrics
  gpFeeTotal: number;
  shippingTotal: number;
  adSpendOrders: number;
  netRevenue: number;
  cogsTotal: number;
  grossProfit: number;
  // Shared expense & profit metrics
  totalOpex: number;
  netProfitAccrual: number;
  netProfitRetail: number;
  cashSurplusAfterOpex: number;
  // 1.8M THB VAT Threshold Projection
  annualProjectedRevenue: number;
  annualProjectedOpex: number;
  annualProjectedNetProfit: number;
  vatThreshold: number;
  vatRemaining: number;
  vatProgressPct: number;
  vatAlertLevel: 'safe' | 'warning' | 'danger';
  // Charts
  revenueByChannel: BreakdownBucket[];
  expenseByCategory: BreakdownBucket[];
}

export interface OverdueInvoiceAlert {
  doc_id: string;
  customer_id: string;
  customer_name: string;
  date: string;
  due_date: string;
  days_outstanding: number;
  days_past_due: number;
  gross_amount: number;
  net_receivable: number;
}

export interface LowStockAlert {
  item_id: string;
  name: string;
  unit: string;
  current_stock: number;
  reorder_point: number;
  shortfall: number;
}

export interface NegativeMarginOrderAlert {
  doc_id: string;
  customer_id: string;
  customer_name: string;
  date: string;
  gross_sales: number;
  gp_fee: number;
  shipping_cost: number;
  ad_spend: number;
  cogs: number;
  net_contribution: number;
}

export interface AlertSummary {
  overdueInvoices: OverdueInvoiceAlert[];
  overdueTotalGross: number;
  lowStockItems: LowStockAlert[];
  negativeMarginOrders: NegativeMarginOrderAlert[];
  totalAlertCount: number;
}
