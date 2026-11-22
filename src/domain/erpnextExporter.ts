import Papa from 'papaparse';
import { zipSync, strToU8 } from 'fflate';
import type {
  Customer,
  CustomerType,
  SoloNexDataset,
} from '../types/solonexos';
import {
  getTodayYmd,
  isSyntheticSummaryExpense,
  round2,
} from './calculations';

export interface ErpNextExportConfig {
  company: string;
  companyAbbr: string;
  cutoverDate: string;
  mode: 'cutover' | 'replay';
  defaultWarehouse: string;
  costCenter: string;
  receivableAccount: string;
  incomeAccount: string;
  cashBankAccount: string;
  whtReceivableAccount: string;
  outputVatAccount: string;
  openingEquityAccount: string;
  defaultExpenseAccount: string;
  categoryAccountMap: Record<string, string>;
}

export interface ErpNextBundleFile {
  filename: string;
  doctype: string;
  submitAfterImport: boolean;
  rowCount: number;
  csv: string;
}

export function deriveCompanyAbbr(shopName: string): string {
  const letters = (shopName ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return letters.slice(0, 4) || 'SOLO';
}

export function defaultErpNextConfig(
  dataset: SoloNexDataset,
): ErpNextExportConfig {
  const company = dataset.settings.shopName.trim() || 'SoloNexOS Company';
  const companyAbbr = deriveCompanyAbbr(company);
  return {
    company,
    companyAbbr,
    cutoverDate: dataset.settings.demoAsOfDate || getTodayYmd(),
    mode: 'cutover',
    defaultWarehouse: `Stores - ${companyAbbr}`,
    costCenter: `Main - ${companyAbbr}`,
    receivableAccount: `Debtors - ${companyAbbr}`,
    incomeAccount: `Sales - ${companyAbbr}`,
    cashBankAccount: `Bank Account - ${companyAbbr}`,
    whtReceivableAccount: `Prepaid WHT Receivable - ${companyAbbr}`,
    outputVatAccount: `VAT Output 7% - ${companyAbbr}`,
    openingEquityAccount: `Temporary Opening - ${companyAbbr}`,
    defaultExpenseAccount: `Administrative Expenses - ${companyAbbr}`,
    categoryAccountMap: {
      'ซอฟต์แวร์และ AI Tools': `Software & IT Expenses - ${companyAbbr}`,
      'อินเทอร์เน็ตและโทรศัพท์': `Telephone & Internet - ${companyAbbr}`,
      'ค่าจ้างฟรีแลนซ์เสริม': `Subcontracting Expense - ${companyAbbr}`,
      'ค่าสถานที่และสาธารณูปโภค': `Rent & Utilities - ${companyAbbr}`,
      'ค่าเดินทางพบลูกค้า': `Travel Expenses - ${companyAbbr}`,
      'ค่าโฆษณาออนไลน์': `Marketing Expenses - ${companyAbbr}`,
      'ค่าโฆษณาสร้างแบรนด์กลาง': `Marketing Expenses - ${companyAbbr}`,
      'บรรจุภัณฑ์และวัสดุแพ็ก': `Packaging Material - ${companyAbbr}`,
      'ค่าขนส่งเข้าคลัง': `Freight & Forwarding - ${companyAbbr}`,
      'วัสดุสิ้นเปลืองสำนักงาน': `Office Expenses - ${companyAbbr}`,
      'ค่าวิชาชีพบัญชี': `Legal & Accounting Fees - ${companyAbbr}`,
    },
  };
}

function toErpNextCsv(
  fields: readonly string[],
  rows: (string | number)[][],
): string {
  return (
    Papa.unparse(
      { fields: [...fields], data: rows },
      { newline: '\r\n' },
    ) + '\r\n'
  );
}

function mapCustomerType(
  ctype: CustomerType,
  taxId: string,
): { customer_type: 'Company' | 'Individual'; customer_group: 'Commercial' | 'Individual' } {
  if (ctype === 'Retail') {
    return { customer_type: 'Individual', customer_group: 'Individual' };
  }
  if (ctype === 'SME' && !taxId.trim()) {
    return { customer_type: 'Individual', customer_group: 'Individual' };
  }
  return { customer_type: 'Company', customer_group: 'Commercial' };
}

function addDaysYmdStr(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

export function buildErpNextImportBundle(
  dataset: SoloNexDataset,
  config: ErpNextExportConfig,
): ErpNextBundleFile[] {
  const files: ErpNextBundleFile[] = [];
  const itemUnitMap = new Map(dataset.items.map((it) => [it.item_id, it.unit]));
  const customerMap = new Map<string, Customer>(
    dataset.customers.map((c) => [c.customer_id, c]),
  );

  // 01_uom.csv (Unique UOMs from items.unit so Item import never fails on Thai units)
  const uniqueUnits = Array.from(
    new Set(dataset.items.map((it) => it.unit.trim()).filter(Boolean)),
  );
  files.push({
    filename: '01_uom.csv',
    doctype: 'UOM',
    submitAfterImport: false,
    rowCount: uniqueUnits.length,
    csv: toErpNextCsv(
      ['uom_name', 'must_be_whole_number'],
      uniqueUnits.map((u) => [u, 0]),
    ),
  });

  // 02_customer.csv
  files.push({
    filename: '02_customer.csv',
    doctype: 'Customer',
    submitAfterImport: false,
    rowCount: dataset.customers.length,
    csv: toErpNextCsv(
      [
        'customer_name',
        'customer_type',
        'customer_group',
        'territory',
        'tax_id',
        'default_currency',
        'customer_details',
      ],
      dataset.customers.map((c) => {
        const mapped = mapCustomerType(c.customer_type, c.tax_id);
        const details = [
          `Legacy ID: ${c.customer_id}`,
          c.province ? `Province: ${c.province}` : '',
          c.notes || '',
        ]
          .filter(Boolean)
          .join(' | ');
        return [
          c.name,
          mapped.customer_type,
          mapped.customer_group,
          'Thailand',
          c.tax_id || '',
          'THB',
          details,
        ];
      }),
    ),
  });

  // 03_contact.csv (Phone & Email belong on Contact linked dynamically to Customer)
  const contactRows: (string | number)[][] = [];
  for (const c of dataset.customers) {
    if (!c.phone && !c.email) continue;
    contactRows.push([
      c.name,
      c.phone || '',
      c.phone ? 1 : 0,
      c.email || '',
      c.email ? 1 : 0,
      'Customer',
      c.name,
    ]);
  }
  files.push({
    filename: '03_contact.csv',
    doctype: 'Contact',
    submitAfterImport: false,
    rowCount: contactRows.length,
    csv: toErpNextCsv(
      [
        'first_name',
        'phone_nos.phone',
        'phone_nos.is_primary_mobile_no',
        'email_ids.email_id',
        'email_ids.is_primary',
        'links.link_doctype',
        'links.link_name',
      ],
      contactRows,
    ),
  });

  // 04_item.csv (Always opening_stock=0; actual stock imported cleanly via Stock Reconciliation)
  files.push({
    filename: '04_item.csv',
    doctype: 'Item',
    submitAfterImport: false,
    rowCount: dataset.items.length,
    csv: toErpNextCsv(
      [
        'item_code',
        'item_name',
        'item_group',
        'stock_uom',
        'is_stock_item',
        'standard_rate',
        'valuation_rate',
        'opening_stock',
        'item_defaults.company',
        'item_defaults.default_warehouse',
        'reorder_levels.warehouse',
        'reorder_levels.warehouse_reorder_level',
        'reorder_levels.warehouse_reorder_qty',
        'reorder_levels.material_request_type',
      ],
      dataset.items.map((it) => {
        const isProduct = it.item_type === 'Product';
        const hasReorder = isProduct && it.reorder_point > 0;
        return [
          it.item_id,
          it.name,
          isProduct ? 'Products' : 'Services',
          it.unit || 'Nos',
          isProduct ? 1 : 0,
          it.selling_price.toFixed(2),
          it.cost_price.toFixed(2),
          0,
          config.company,
          isProduct ? config.defaultWarehouse : '',
          hasReorder ? config.defaultWarehouse : '',
          hasReorder ? it.reorder_point : '',
          hasReorder ? it.reorder_point : '',
          hasReorder ? 'Purchase' : '',
        ];
      }),
    ),
  });

  // 05_stock_reconciliation.csv (Product items only)
  const productItems = dataset.items.filter((it) => it.item_type === 'Product');
  const firstOrderDate = dataset.documents
    .filter((d) => d.doc_type === 'INV')
    .map((d) => d.date)
    .sort()[0];
  const reconDate =
    config.mode === 'cutover'
      ? config.cutoverDate
      : firstOrderDate
        ? addDaysYmdStr(firstOrderDate, -1)
        : config.cutoverDate;

  const reconRows: (string | number)[][] = productItems.map((it, idx) => {
    const qty =
      config.mode === 'cutover' ? it.current_stock : it.opening_stock;
    return [
      idx === 0 ? config.company : '',
      idx === 0 ? 'Opening Stock' : '',
      idx === 0 ? reconDate : '',
      idx === 0 ? '00:00:00' : '',
      idx === 0 ? 1 : '',
      idx === 0 ? config.openingEquityAccount : '',
      idx === 0 ? config.costCenter : '',
      it.item_id,
      config.defaultWarehouse,
      qty,
      it.cost_price.toFixed(2),
    ];
  });
  files.push({
    filename: '05_stock_reconciliation.csv',
    doctype: 'Stock Reconciliation',
    submitAfterImport: true,
    rowCount: productItems.length > 0 ? 1 : 0,
    csv: toErpNextCsv(
      [
        'company',
        'purpose',
        'posting_date',
        'posting_time',
        'set_posting_time',
        'expense_account',
        'cost_center',
        'items.item_code',
        'items.warehouse',
        'items.qty',
        'items.valuation_rate',
      ],
      reconRows,
    ),
  });

  // 06_sales_invoice.csv
  const targetInvoices = dataset.documents
    .filter((d) => {
      if (d.doc_type === 'QT' || d.status === 'Cancelled' || d.status === 'Draft') {
        return false;
      }
      if (config.mode === 'cutover') {
        return (
          d.doc_type === 'INV' &&
          (d.status === 'Submitted' || d.status === 'Partial')
        );
      }
      return d.doc_type === 'INV' || d.doc_type === 'CN';
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const sinvRows: (string | number)[][] = [];
  let sinvCount = 0;
  for (const doc of targetInvoices) {
    sinvCount += 1;
    const isReturn = doc.doc_type === 'CN';
    const isCutover = config.mode === 'cutover';
    const customerName =
      customerMap.get(doc.customer_id)?.name || doc.customer_name;
    const lineItems = doc.items.length > 0 ? doc.items : [];

    lineItems.forEach((line, idx) => {
      const qtyVal = isReturn ? -Math.abs(line.qty) : line.qty;
      const uom = itemUnitMap.get(line.item_id) || 'Nos';
      const isParent = idx === 0;
      const hasVat = (doc.vat_amount ?? 0) > 0;
      sinvRows.push([
        isParent ? doc.doc_id : '',
        isParent ? config.company : '',
        isParent ? customerName : '',
        isParent ? doc.date : '',
        isParent ? doc.due_date || doc.date : '',
        isParent ? 1 : '',
        isParent ? 'THB' : '',
        isParent ? (isCutover ? 'Yes' : 'No') : '',
        isParent ? (isReturn ? 1 : 0) : '',
        isParent ? (doc.source_inv_id ?? '') : '',
        isParent ? (isCutover ? 0 : doc.stock_deducted ? 1 : 0) : '',
        isParent ? config.receivableAccount : '',
        isParent ? doc.doc_id : '',
        line.item_id,
        line.item_name,
        qtyVal,
        uom,
        line.unit_price.toFixed(2),
        config.incomeAccount,
        config.costCenter,
        !isCutover && doc.stock_deducted ? config.defaultWarehouse : '',
        isParent && hasVat ? 'On Net Total' : '',
        isParent && hasVat ? config.outputVatAccount : '',
        isParent && hasVat ? 'VAT 7%' : '',
        isParent && hasVat ? ((doc.vat_rate ?? 0.07) * 100).toFixed(2) : '',
      ]);
    });
  }
  files.push({
    filename: '06_sales_invoice.csv',
    doctype: 'Sales Invoice',
    submitAfterImport: true,
    rowCount: sinvCount,
    csv: toErpNextCsv(
      [
        'name',
        'company',
        'customer',
        'posting_date',
        'due_date',
        'set_posting_time',
        'currency',
        'is_opening',
        'is_return',
        'return_against',
        'update_stock',
        'debit_to',
        'po_no',
        'items.item_code',
        'items.item_name',
        'items.qty',
        'items.uom',
        'items.rate',
        'items.income_account',
        'items.cost_center',
        'items.warehouse',
        'taxes.charge_type',
        'taxes.account_head',
        'taxes.description',
        'taxes.rate',
      ],
      sinvRows,
    ),
  });

  if (config.mode === 'replay') {
    // 07_payment_entry.csv (Replay only — includes Paid + Partial installments with WHT deductions & VAT 7%)
    const peRows: (string | number)[][] = [];
    let peCount = 0;

    for (const doc of targetInvoices) {
      if (doc.doc_type !== 'INV') continue;
      const customerName =
        customerMap.get(doc.customer_id)?.name || doc.customer_name;

      const installments =
        doc.payments && doc.payments.length > 0
          ? doc.payments
          : doc.status === 'Paid'
            ? [
                {
                  payment_id: `PAY-${doc.doc_id}`,
                  date: doc.paid_date || doc.date,
                  amount_gross: doc.gross_amount,
                  vat_amount: doc.vat_amount,
                  wht_amount: doc.wht_amount,
                  amount_net: doc.net_receivable,
                  method: 'Wire Transfer',
                },
              ]
            : [];

      for (const p of installments) {
        peCount += 1;
        const allocatedGross = round2(p.amount_gross + (p.vat_amount ?? 0));
        peRows.push([
          'Receive',
          'Customer',
          config.company,
          customerName,
          p.date,
          p.date,
          doc.doc_id,
          p.method || 'Wire Transfer',
          config.receivableAccount,
          config.cashBankAccount,
          p.amount_net.toFixed(2),
          p.amount_net.toFixed(2),
          'Sales Invoice',
          doc.doc_id,
          allocatedGross.toFixed(2),
          p.wht_amount > 0 ? config.whtReceivableAccount : '',
          p.wht_amount > 0 ? config.costCenter : '',
          p.wht_amount > 0 ? p.wht_amount.toFixed(2) : '',
        ]);
      }
    }

    files.push({
      filename: '07_payment_entry.csv',
      doctype: 'Payment Entry',
      submitAfterImport: true,
      rowCount: peCount,
      csv: toErpNextCsv(
        [
          'payment_type',
          'party_type',
          'company',
          'party',
          'posting_date',
          'reference_date',
          'reference_no',
          'mode_of_payment',
          'paid_from',
          'paid_to',
          'paid_amount',
          'received_amount',
          'references.reference_doctype',
          'references.reference_name',
          'references.allocated_amount',
          'deductions.account',
          'deductions.cost_center',
          'deductions.amount',
        ],
        peRows,
      ),
    });

    // 08_journal_entry_opex.csv (Double-entry balanced 2 rows per OpEx, skipping synthetic rows)
    const recognizedIds = new Set(
      targetInvoices.filter((d) => d.doc_type === 'INV').map((d) => d.doc_id),
    );
    const opexRows = dataset.ledger.filter(
      (e) =>
        e.type === 'EXPENSE' && !isSyntheticSummaryExpense(e, recognizedIds),
    );

    const jeRows: (string | number)[][] = [];
    for (const exp of opexRows) {
      const expAccount =
        config.categoryAccountMap[exp.category] || config.defaultExpenseAccount;
      const amt = round2(exp.amount).toFixed(2);
      // Row 1: Debit Expense
      jeRows.push([
        'Bank Entry',
        config.company,
        exp.date,
        exp.entry_id,
        exp.date,
        `[${exp.doc_ref || exp.entry_id}] ${exp.description}`,
        expAccount,
        config.costCenter,
        amt,
        '0.00',
      ]);
      // Row 2: Credit Cash/Bank
      jeRows.push([
        '',
        '',
        '',
        '',
        '',
        '',
        config.cashBankAccount,
        config.costCenter,
        '0.00',
        amt,
      ]);
    }

    files.push({
      filename: '08_journal_entry_opex.csv',
      doctype: 'Journal Entry',
      submitAfterImport: true,
      rowCount: opexRows.length,
      csv: toErpNextCsv(
        [
          'voucher_type',
          'company',
          'posting_date',
          'cheque_no',
          'cheque_date',
          'user_remark',
          'accounts.account',
          'accounts.cost_center',
          'accounts.debit_in_account_currency',
          'accounts.credit_in_account_currency',
        ],
        jeRows,
      ),
    });
  }

  // 00_IMPORT_GUIDE.txt (always first in UI / ZIP)
  const guideLines = [
    `SoloNexOS -> ERPNext v15 Data Import Guide`,
    `==========================================`,
    `Company: ${config.company} (Abbr: ${config.companyAbbr})`,
    `Migration Mode: ${config.mode === 'cutover' ? 'Cutover Opening Balances (Recommended)' : 'Full Historical Replay'}`,
    `Cutover Date: ${config.cutoverDate}`,
    ``,
    `PRE-REQUISITES IN ERPNEXT v15:`,
    `1. Create Company "${config.company}" with Abbr "${config.companyAbbr}" and Currency "THB".`,
    `2. Ensure Customer Groups ("Commercial", "Individual"), Item Groups ("Services", "Products"),`,
    `   and Territory ("Thailand") exist.`,
    `3. Ensure Accounts exist in Chart of Accounts:`,
    `   - Receivable: ${config.receivableAccount}`,
    `   - Income: ${config.incomeAccount}`,
    `   - Bank/Cash: ${config.cashBankAccount}`,
    `   - WHT Asset: ${config.whtReceivableAccount}`,
    `   - Output VAT 7% (if VAT registered): ${config.outputVatAccount}`,
    `   - Opening Equity: ${config.openingEquityAccount}`,
    `   - Warehouse: ${config.defaultWarehouse}`,
    `   (Install erpnext_thailand if VAT 7% / PND 3 / PND 53 compliance is required.)`,
    ``,
    `IMPORT SEQUENCE IN ERPNEXT DATA IMPORT TOOL:`,
    ...files.map(
      (f, i) =>
        `${i + 1}. ${f.filename} -> DocType: "${f.doctype}" (${f.rowCount} records)${
          f.submitAfterImport ? ' [Check "Submit After Import"]' : ''
        }`,
    ),
  ];

  const guideFile: ErpNextBundleFile = {
    filename: '00_IMPORT_GUIDE.txt',
    doctype: 'Guide',
    submitAfterImport: false,
    rowCount: guideLines.length,
    csv: guideLines.join('\r\n') + '\r\n',
  };

  return [guideFile, ...files];
}

export function createErpNextZipBytes(files: ErpNextBundleFile[]): Uint8Array {
  const archive: Record<string, Uint8Array> = {};
  for (const file of files) {
    archive[file.filename] = strToU8(file.csv);
  }
  return zipSync(archive, { level: 6 });
}
