import type {
  SoloNexDataset,
  ThaiIncomeSection,
} from '../types/solonexos';
import {
  getDocumentCogs,
  isSyntheticSummaryExpense,
  round2,
} from './calculations';
import { unparseWithBom } from './csvBridge';

export interface Pp30SalesRow {
  doc_id: string;
  doc_type: 'INV' | 'CN';
  date: string;
  customer_id: string;
  customer_name: string;
  customer_tax_id: string;
  customer_branch: string;
  tax_base: number;
  vat_rate: number;
  vat_amount: number;
  grand_total: number;
  status: string;
}

export interface Pp30PurchaseRow {
  entry_id: string;
  date: string;
  tax_invoice_no: string;
  vendor_name: string;
  vendor_tax_id: string;
  category: string;
  description: string;
  tax_base: number;
  vat_amount: number;
  gross_with_vat: number;
}

export interface Pp30Report {
  yearMonth: string;
  salesRows: Pp30SalesRow[];
  purchaseRows: Pp30PurchaseRow[];
  totalSalesBase: number;
  outputVat: number;
  totalPurchaseBase: number;
  inputVat: number;
  netVatPayable: number;
  isCreditCarryForward: boolean;
}

export function buildPp30Report(
  dataset: SoloNexDataset,
  yearMonth: string,
): Pp30Report {
  const customerMap = new Map(
    dataset.customers.map((c) => [c.customer_id, c]),
  );

  const vatDocs = dataset.documents
    .filter((d) => {
      if (!d.date.startsWith(yearMonth)) return false;
      if (d.doc_type === 'QT' || d.status === 'Draft' || d.status === 'Cancelled') {
        return false;
      }
      return (d.vat_amount ?? 0) > 0;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.doc_id.localeCompare(b.doc_id));

  const salesRows: Pp30SalesRow[] = vatDocs.map((doc) => {
    const cust = customerMap.get(doc.customer_id);
    const sign = doc.doc_type === 'CN' ? -1 : 1;
    const vatAmount = round2(sign * (doc.vat_amount ?? 0));
    const taxBase = round2(sign * doc.gross_amount);
    const grandTotal = round2(
      sign * (doc.grand_total ?? doc.gross_amount + (doc.vat_amount ?? 0)),
    );
    return {
      doc_id: doc.doc_id,
      doc_type: doc.doc_type === 'CN' ? 'CN' : 'INV',
      date: doc.date,
      customer_id: doc.customer_id,
      customer_name: doc.customer_name,
      customer_tax_id: cust?.tax_id || '',
      customer_branch: cust?.branch_code || '00000',
      tax_base: taxBase,
      vat_rate: doc.vat_rate ?? 0.07,
      vat_amount: vatAmount,
      grand_total: grandTotal,
      status: doc.status,
    };
  });

  const recognizedDocIds = new Set(
    dataset.documents
      .filter(
        (d) =>
          d.doc_type === 'INV' &&
          (d.status === 'Submitted' ||
            d.status === 'Partial' ||
            d.status === 'Paid'),
      )
      .map((d) => d.doc_id),
  );

  const inputEntries = dataset.ledger
    .filter(
      (e) =>
        e.type === 'EXPENSE' &&
        e.date.startsWith(yearMonth) &&
        !isSyntheticSummaryExpense(e, recognizedDocIds) &&
        (e.vat_amount ?? 0) > 0,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.entry_id.localeCompare(b.entry_id));

  const purchaseRows: Pp30PurchaseRow[] = inputEntries.map((e) => {
    const taxBase = round2(e.amount);
    const vatAmount = round2(e.vat_amount ?? 0);
    return {
      entry_id: e.entry_id,
      date: e.date,
      tax_invoice_no: e.tax_invoice_no || e.doc_ref || e.entry_id,
      vendor_name: e.vendor_name || '-',
      vendor_tax_id: e.vendor_tax_id || '',
      category: e.category,
      description: e.description,
      tax_base: taxBase,
      vat_amount: vatAmount,
      gross_with_vat: round2(taxBase + vatAmount),
    };
  });

  const totalSalesBase = round2(
    salesRows.reduce((s, r) => s + r.tax_base, 0),
  );
  const outputVat = round2(salesRows.reduce((s, r) => s + r.vat_amount, 0));
  const totalPurchaseBase = round2(
    purchaseRows.reduce((s, r) => s + r.tax_base, 0),
  );
  const inputVat = round2(purchaseRows.reduce((s, r) => s + r.vat_amount, 0));
  const netVatPayable = round2(outputVat - inputVat);

  return {
    yearMonth,
    salesRows,
    purchaseRows,
    totalSalesBase,
    outputVat,
    totalPurchaseBase,
    inputVat,
    netVatPayable,
    isCreditCarryForward: netVatPayable < 0,
  };
}

export function exportPp30OutputVatCsv(report: Pp30Report): string {
  return unparseWithBom(
    [
      'year_month',
      'date',
      'doc_id',
      'doc_type',
      'customer_name',
      'customer_tax_id',
      'customer_branch',
      'tax_base',
      'vat_rate',
      'output_vat',
      'grand_total',
      'status',
    ],
    report.salesRows.map((r) => [
      report.yearMonth,
      r.date,
      r.doc_id,
      r.doc_type,
      r.customer_name,
      r.customer_tax_id,
      r.customer_branch,
      r.tax_base.toFixed(2),
      r.vat_rate.toFixed(2),
      r.vat_amount.toFixed(2),
      r.grand_total.toFixed(2),
      r.status,
    ]),
  );
}

export function exportPp30InputVatCsv(report: Pp30Report): string {
  return unparseWithBom(
    [
      'year_month',
      'date',
      'entry_id',
      'tax_invoice_no',
      'vendor_name',
      'vendor_tax_id',
      'category',
      'description',
      'tax_base',
      'input_vat',
      'gross_with_vat',
    ],
    report.purchaseRows.map((r) => [
      report.yearMonth,
      r.date,
      r.entry_id,
      r.tax_invoice_no,
      r.vendor_name,
      r.vendor_tax_id,
      r.category,
      r.description,
      r.tax_base.toFixed(2),
      r.vat_amount.toFixed(2),
      r.gross_with_vat.toFixed(2),
    ]),
  );
}

export function buildETaxSummaryJson(
  dataset: SoloNexDataset,
  yearMonth: string,
): string {
  const report = buildPp30Report(dataset, yearMonth);
  const payload = {
    schemaVersion: 'solonexos-etax-bridge/1.0',
    generatedAt: new Date().toISOString(),
    isLegallySignedETax: false,
    disclaimer:
      'ไฟล์ JSON เตรียมข้อมูลภาษีมูลค่าเพิ่ม / e-Tax Handoff เบื้องต้นเท่านั้น ยังไม่ใช่เอกสารลงลายมือชื่อดิจิทัล (CA) ตามมาตรา 86/4 แห่งประมวลรัษฎากร โปรดตรวจสอบกับนักบัญชีหรือผู้ให้บริการ e-Tax ก่อนนำส่งกรมสรรพากร',
    seller: {
      shopName: dataset.settings.shopName,
      ownerName: dataset.settings.ownerName,
      taxId: dataset.settings.taxId,
      branchCode: dataset.settings.branchCode || '00000',
      address: dataset.settings.address,
      phone: dataset.settings.phone,
      vatRegistered: dataset.settings.vatRegistered,
    },
    period: yearMonth,
    pp30Summary: {
      totalSalesBase: report.totalSalesBase,
      outputVat: report.outputVat,
      totalPurchaseBase: report.totalPurchaseBase,
      inputVat: report.inputVat,
      netVatPayable: report.netVatPayable,
      isCreditCarryForward: report.isCreditCarryForward,
    },
    documents: report.salesRows,
    purchaseTaxEntriesCount: report.purchaseRows.length,
  };
  return JSON.stringify(payload, null, 2);
}

// --- 50 ทวิ (Withholding Tax Receivable Tracker) ---

export interface Wht50TawiRow {
  doc_id: string;
  doc_type: 'INV' | 'CN';
  date: string;
  customer_id: string;
  customer_name: string;
  customer_tax_id: string;
  tax_base: number;
  wht_rate: number;
  wht_amount: number;
  status: string;
  wht_cert_received: boolean;
  wht_cert_no: string;
}

export interface WhtCustomerBreakdown {
  customer_id: string;
  customer_name: string;
  customer_tax_id: string;
  docCount: number;
  totalTaxBase: number;
  totalWhtAmount: number;
  pendingCount: number;
}

export interface Wht50TawiSummary {
  taxYear: string;
  rows: Wht50TawiRow[];
  byCustomer: WhtCustomerBreakdown[];
  totalTaxBase: number;
  totalWhtAmount: number;
  collectedCount: number;
  collectedWhtAmount: number;
  pendingCount: number;
  pendingWhtAmount: number;
}

export function buildWht50TawiSummary(
  dataset: SoloNexDataset,
  taxYear: string,
): Wht50TawiSummary {
  const customerMap = new Map(
    dataset.customers.map((c) => [c.customer_id, c]),
  );

  const targetDocs = dataset.documents
    .filter((d) => {
      if (!d.date.startsWith(taxYear)) return false;
      if (d.doc_type === 'QT' || d.status === 'Draft' || d.status === 'Cancelled') {
        return false;
      }
      return (d.wht_amount ?? 0) > 0;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.doc_id.localeCompare(b.doc_id));

  const rows: Wht50TawiRow[] = targetDocs.map((d) => {
    const cust = customerMap.get(d.customer_id);
    const sign = d.doc_type === 'CN' ? -1 : 1;
    return {
      doc_id: d.doc_id,
      doc_type: d.doc_type === 'CN' ? 'CN' : 'INV',
      date: d.date,
      customer_id: d.customer_id,
      customer_name: d.customer_name,
      customer_tax_id: cust?.tax_id || '',
      tax_base: round2(sign * d.gross_amount),
      wht_rate: d.wht_rate,
      wht_amount: round2(sign * d.wht_amount),
      status: d.status,
      wht_cert_received:
        d.doc_type === 'CN' ? true : Boolean(d.wht_cert_received),
      wht_cert_no: d.wht_cert_no ?? '',
    };
  });

  const byCustMap = new Map<string, WhtCustomerBreakdown>();
  let totalTaxBase = 0;
  let totalWhtAmount = 0;
  let collectedCount = 0;
  let collectedWhtAmount = 0;
  let pendingCount = 0;
  let pendingWhtAmount = 0;

  for (const r of rows) {
    totalTaxBase = round2(totalTaxBase + r.tax_base);
    totalWhtAmount = round2(totalWhtAmount + r.wht_amount);

    if (r.doc_type === 'INV') {
      if (r.wht_cert_received) {
        collectedCount += 1;
        collectedWhtAmount = round2(collectedWhtAmount + r.wht_amount);
      } else {
        pendingCount += 1;
        pendingWhtAmount = round2(pendingWhtAmount + r.wht_amount);
      }
    }

    const existing = byCustMap.get(r.customer_id) ?? {
      customer_id: r.customer_id,
      customer_name: r.customer_name,
      customer_tax_id: r.customer_tax_id,
      docCount: 0,
      totalTaxBase: 0,
      totalWhtAmount: 0,
      pendingCount: 0,
    };
    existing.docCount += 1;
    existing.totalTaxBase = round2(existing.totalTaxBase + r.tax_base);
    existing.totalWhtAmount = round2(existing.totalWhtAmount + r.wht_amount);
    if (r.doc_type === 'INV' && !r.wht_cert_received) {
      existing.pendingCount += 1;
    }
    byCustMap.set(r.customer_id, existing);
  }

  return {
    taxYear,
    rows,
    byCustomer: Array.from(byCustMap.values()).sort(
      (a, b) => b.totalWhtAmount - a.totalWhtAmount,
    ),
    totalTaxBase,
    totalWhtAmount,
    collectedCount,
    collectedWhtAmount,
    pendingCount,
    pendingWhtAmount,
  };
}

export function exportWht50TawiCsv(summary: Wht50TawiSummary): string {
  return unparseWithBom(
    [
      'tax_year',
      'date',
      'doc_id',
      'doc_type',
      'customer_id',
      'customer_name',
      'customer_tax_id',
      'tax_base',
      'wht_rate',
      'wht_amount',
      'doc_status',
      'cert_50tawi_received',
      'cert_50tawi_no',
    ],
    summary.rows.map((r) => [
      summary.taxYear,
      r.date,
      r.doc_id,
      r.doc_type,
      r.customer_id,
      r.customer_name,
      r.customer_tax_id,
      r.tax_base.toFixed(2),
      r.wht_rate.toFixed(4),
      r.wht_amount.toFixed(2),
      r.status,
      r.wht_cert_received ? 'YES' : 'NO',
      r.wht_cert_no,
    ]),
  );
}

// --- ภ.ง.ด.90 / ภ.ง.ด.94 Personal Income Tax Estimator ---

export function calculateThaiPitProgressiveTax(
  netTaxableIncome: number,
): number {
  const income = Math.max(0, netTaxableIncome);
  const brackets: [number, number][] = [
    [150_000, 0],
    [300_000, 0.05],
    [500_000, 0.1],
    [750_000, 0.15],
    [1_000_000, 0.2],
    [2_000_000, 0.25],
    [5_000_000, 0.3],
    [Number.POSITIVE_INFINITY, 0.35],
  ];

  let prevCap = 0;
  let tax = 0;
  for (const [cap, rate] of brackets) {
    if (income <= prevCap) break;
    const taxableInBand = Math.min(income, cap) - prevCap;
    tax += taxableInBand * rate;
    prevCap = cap;
  }
  return round2(tax);
}

export interface PitMethodCalculation {
  method: 'flat' | 'actual';
  label: string;
  expenseDeduction: number;
  totalAllowances: number;
  netTaxableIncome: number;
  grossTax: number;
  netTaxPayable: number; // positive = pay extra, negative = refundable WHT credit
}

export interface ThaiPitEstimate {
  taxYear: string;
  incomeSection: ThaiIncomeSection;
  annualGrossIncome: number;
  actualDeductibleExpenses: number;
  whtCreditTotal: number;
  flat: PitMethodCalculation;
  actual: PitMethodCalculation;
  recommendedMethod: 'flat' | 'actual' | 'equal';
  taxSavings: number;
  pnd94: {
    applicable: boolean;
    h1GrossIncome: number;
    h1ActualExpenses: number;
    h1WhtCredit: number;
    h1HalfAllowance: number;
    estimatedHalfYearTaxFlat: number;
    estimatedHalfYearTaxActual: number;
  };
}

function computeFlatDeduction(
  grossIncome: number,
  section: ThaiIncomeSection,
): { deduction: number; label: string } {
  if (section === '40(2)') {
    return {
      deduction: Math.min(round2(grossIncome * 0.5), 100_000),
      label: 'หักเหมา 50% (ไม่เกิน 100,000 บาท — ม.40(2))',
    };
  }
  if (section === '40(6)') {
    return {
      deduction: round2(grossIncome * 0.3),
      label: 'หักเหมา 30% (วิชาชีพอิสระ — ม.40(6))',
    };
  }
  return {
    deduction: round2(grossIncome * 0.6),
    label: 'หักเหมา 60% (พาณิชย์/การขาย/ธุรกิจ — ม.40(8))',
  };
}

function summarizeTaxPeriod(
  dataset: SoloNexDataset,
  prefixFilter: (date: string) => boolean,
): { grossIncome: number; actualExpenses: number; whtCredit: number } {
  const recognizedInvs = dataset.documents.filter(
    (d) =>
      d.doc_type === 'INV' &&
      (d.status === 'Submitted' ||
        d.status === 'Partial' ||
        d.status === 'Paid') &&
      prefixFilter(d.date),
  );
  const creditNotes = dataset.documents.filter(
    (d) =>
      d.doc_type === 'CN' &&
      d.status !== 'Draft' &&
      d.status !== 'Cancelled' &&
      prefixFilter(d.date),
  );

  const allRecognizedDocIds = new Set(
    dataset.documents
      .filter(
        (d) =>
          d.doc_type === 'INV' &&
          (d.status === 'Submitted' ||
            d.status === 'Partial' ||
            d.status === 'Paid'),
      )
      .map((d) => d.doc_id),
  );

  const standaloneIncome = dataset.ledger.filter(
    (e) =>
      e.type === 'INCOME' &&
      prefixFilter(e.date) &&
      (!e.doc_ref || !allRecognizedDocIds.has(e.doc_ref)),
  );
  const opexEntries = dataset.ledger.filter(
    (e) =>
      e.type === 'EXPENSE' &&
      prefixFilter(e.date) &&
      !isSyntheticSummaryExpense(e, allRecognizedDocIds),
  );

  const grossIncome = round2(
    Math.max(
      0,
      recognizedInvs.reduce((s, d) => s + d.gross_amount, 0) +
        standaloneIncome.reduce((s, e) => s + e.amount, 0) -
        creditNotes.reduce((s, cn) => s + cn.gross_amount, 0),
    ),
  );

  const orderFees = recognizedInvs.reduce(
    (s, d) => s + (d.gp_fee || 0) + (d.shipping_cost || 0) + (d.ad_spend || 0),
    0,
  );
  const netCogs = Math.max(
    0,
    recognizedInvs.reduce((s, d) => s + getDocumentCogs(d), 0) -
      creditNotes.reduce((s, cn) => s + getDocumentCogs(cn), 0),
  );
  const opex = opexEntries.reduce((s, e) => s + e.amount, 0);
  const actualExpenses = round2(orderFees + netCogs + opex);

  const whtCredit = round2(
    Math.max(
      0,
      recognizedInvs.reduce((s, d) => s + d.wht_amount, 0) +
        standaloneIncome.reduce((s, e) => s + (e.wht_amount || 0), 0) -
        creditNotes.reduce((s, cn) => s + cn.wht_amount, 0),
    ),
  );

  return { grossIncome, actualExpenses, whtCredit };
}

export function estimateThaiPersonalIncomeTax(
  dataset: SoloNexDataset,
  taxYear: string,
  options: {
    incomeSection: ThaiIncomeSection;
    personalAllowance?: number;
    extraAllowances?: number;
  },
): ThaiPitEstimate {
  const personalAllowance = Math.max(0, options.personalAllowance ?? 60_000);
  const extraAllowances = Math.max(0, options.extraAllowances ?? 0);
  const totalAllowances = round2(personalAllowance + extraAllowances);

  const fullYear = summarizeTaxPeriod(dataset, (date) =>
    date.startsWith(taxYear),
  );

  const flatInfo = computeFlatDeduction(
    fullYear.grossIncome,
    options.incomeSection,
  );
  const flatNetTaxable = round2(
    Math.max(0, fullYear.grossIncome - flatInfo.deduction - totalAllowances),
  );
  const flatGrossTax = calculateThaiPitProgressiveTax(flatNetTaxable);
  const flat: PitMethodCalculation = {
    method: 'flat',
    label: flatInfo.label,
    expenseDeduction: flatInfo.deduction,
    totalAllowances,
    netTaxableIncome: flatNetTaxable,
    grossTax: flatGrossTax,
    netTaxPayable: round2(flatGrossTax - fullYear.whtCredit),
  };

  const actualNetTaxable = round2(
    Math.max(0, fullYear.grossIncome - fullYear.actualExpenses - totalAllowances),
  );
  const actualGrossTax = calculateThaiPitProgressiveTax(actualNetTaxable);
  const actual: PitMethodCalculation = {
    method: 'actual',
    label: 'หักค่าใช้จ่ายตามจริง (ต้นทุน + GP/ขนส่ง/แอด + OpEx มีบิล)',
    expenseDeduction: fullYear.actualExpenses,
    totalAllowances,
    netTaxableIncome: actualNetTaxable,
    grossTax: actualGrossTax,
    netTaxPayable: round2(actualGrossTax - fullYear.whtCredit),
  };

  const diff = round2(flat.netTaxPayable - actual.netTaxPayable);
  const recommendedMethod: ThaiPitEstimate['recommendedMethod'] =
    Math.abs(diff) < 0.01 ? 'equal' : diff > 0 ? 'actual' : 'flat';

  // H1 (Jan-Jun) ภ.ง.ด.94 estimate
  const h1 = summarizeTaxPeriod(
    dataset,
    (date) =>
      date.startsWith(taxYear) &&
      Number.parseInt(date.slice(5, 7), 10) >= 1 &&
      Number.parseInt(date.slice(5, 7), 10) <= 6,
  );
  const h1HalfAllowance = round2(totalAllowances / 2);
  const h1FlatDed = computeFlatDeduction(
    h1.grossIncome,
    options.incomeSection,
  ).deduction;
  const h1TaxableFlat = round2(
    Math.max(0, h1.grossIncome - h1FlatDed - h1HalfAllowance),
  );
  const h1TaxableActual = round2(
    Math.max(0, h1.grossIncome - h1.actualExpenses - h1HalfAllowance),
  );

  return {
    taxYear,
    incomeSection: options.incomeSection,
    annualGrossIncome: fullYear.grossIncome,
    actualDeductibleExpenses: fullYear.actualExpenses,
    whtCreditTotal: fullYear.whtCredit,
    flat,
    actual,
    recommendedMethod,
    taxSavings: round2(Math.abs(diff)),
    pnd94: {
      applicable: options.incomeSection !== '40(2)',
      h1GrossIncome: h1.grossIncome,
      h1ActualExpenses: h1.actualExpenses,
      h1WhtCredit: h1.whtCredit,
      h1HalfAllowance,
      estimatedHalfYearTaxFlat: round2(
        calculateThaiPitProgressiveTax(h1TaxableFlat) - h1.whtCredit,
      ),
      estimatedHalfYearTaxActual: round2(
        calculateThaiPitProgressiveTax(h1TaxableActual) - h1.whtCredit,
      ),
    },
  };
}
