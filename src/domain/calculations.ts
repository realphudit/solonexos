import type {
  BreakdownBucket,
  BusinessDocument,
  BusinessMode,
  DashboardMetrics,
  LedgerEntry,
  PeriodFilter,
  TopCustomerMetric,
  TopItemMetric,
} from '../types/solonexos';

export const VAT_THRESHOLD_THB = 1_800_000;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface DocumentVatBreakdown {
  preVat: number;
  vatRate: number;
  vatAmount: number;
  grandTotal: number;
  whtAmount: number;
  netReceivable: number;
}

export function getDocumentVatBreakdown(
  doc: BusinessDocument,
): DocumentVatBreakdown {
  const preVat = round2(doc.gross_amount);
  const vatRate = Math.max(0, doc.vat_rate ?? 0);
  const vatAmount =
    doc.vat_amount !== undefined
      ? round2(doc.vat_amount)
      : vatRate > 0
        ? round2(preVat * vatRate)
        : 0;
  const grandTotal =
    doc.grand_total !== undefined
      ? round2(doc.grand_total)
      : round2(preVat + vatAmount);
  return {
    preVat,
    vatRate,
    vatAmount,
    grandTotal,
    whtAmount: round2(doc.wht_amount),
    netReceivable: round2(doc.net_receivable),
  };
}

export interface PaymentProgress {
  paidGross: number;
  paidVat: number;
  paidWht: number;
  paidNet: number;
  remainingGross: number;
  remainingVat: number;
  remainingWht: number;
  remainingNet: number;
}

export function getDocumentPaymentProgress(
  doc: BusinessDocument,
): PaymentProgress {
  if (doc.status === 'Cancelled' || doc.doc_type !== 'INV') {
    return {
      paidGross: 0,
      paidVat: 0,
      paidWht: 0,
      paidNet: 0,
      remainingGross: 0,
      remainingVat: 0,
      remainingWht: 0,
      remainingNet: 0,
    };
  }
  const { vatAmount } = getDocumentVatBreakdown(doc);
  if (doc.status === 'Paid' && doc.paid_amount === undefined) {
    return {
      paidGross: doc.gross_amount,
      paidVat: vatAmount,
      paidWht: doc.wht_amount,
      paidNet: doc.net_receivable,
      remainingGross: 0,
      remainingVat: 0,
      remainingWht: 0,
      remainingNet: 0,
    };
  }
  const paidGross = round2(Math.min(doc.gross_amount, doc.paid_amount ?? 0));
  const paidVat = round2(Math.min(vatAmount, doc.paid_vat_amount ?? 0));
  const paidWht = round2(Math.min(doc.wht_amount, doc.paid_wht_amount ?? 0));
  const paidNet = round2(Math.min(doc.net_receivable, doc.paid_net_amount ?? 0));
  return {
    paidGross,
    paidVat,
    paidWht,
    paidNet,
    remainingGross: round2(Math.max(0, doc.gross_amount - paidGross)),
    remainingVat: round2(Math.max(0, vatAmount - paidVat)),
    remainingWht: round2(Math.max(0, doc.wht_amount - paidWht)),
    remainingNet: round2(Math.max(0, doc.net_receivable - paidNet)),
  };
}

const ORDER_DEDUCTION_CATEGORIES = [
  'ค่าธรรมเนียมแพลตฟอร์ม',
  'ค่าธรรมเนียม/ขนส่ง/แอดออเดอร์',
  'ค่าจัดส่งสินค้า',
  'ค่าโฆษณารายออเดอร์',
  'ต้นทุนสินค้าที่ขาย',
  'ใบลดหนี้/รับคืนสินค้า',
];

export function isSyntheticSummaryExpense(
  entry: LedgerEntry,
  recognizedDocIds?: ReadonlySet<string>,
): boolean {
  if (entry.type !== 'EXPENSE') return false;
  if (
    entry.doc_ref.startsWith('DED-') ||
    entry.doc_ref.startsWith('COGS-') ||
    entry.doc_ref.startsWith('SUM-') ||
    entry.doc_ref.startsWith('CN-')
  ) {
    return true;
  }
  if (
    recognizedDocIds &&
    entry.doc_ref &&
    recognizedDocIds.has(entry.doc_ref) &&
    ORDER_DEDUCTION_CATEGORIES.some((prefix) =>
      entry.category.startsWith(prefix),
    )
  ) {
    return true;
  }
  return false;
}

export function getDocumentCogs(doc: BusinessDocument): number {
  return round2(
    doc.items.reduce((sum, line) => sum + (line.cost_price || 0) * line.qty, 0),
  );
}

/**
 * Returns today's date (YYYY-MM-DD) in Asia/Bangkok (UTC+7) to prevent
 * off-by-one UTC date bugs between 00:00 and 06:59 Thailand time.
 */
export function getTodayYmd(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getQuarterFromYmd(ymd: string): string {
  if (!ymd || ymd.length < 7) return '';
  const year = ymd.slice(0, 4);
  const month = Number.parseInt(ymd.slice(5, 7), 10);
  if (!Number.isFinite(month) || month < 1 || month > 12) return '';
  const q = Math.ceil(month / 3);
  return `${year}-Q${q}`;
}

export function matchesPeriod(ymd: string, period: PeriodFilter): boolean {
  if (period.type === 'all' || !period.value) return true;
  if (period.type === 'quarter') {
    return getQuarterFromYmd(ymd) === period.value;
  }
  return ymd.startsWith(period.value);
}

export function getAvailablePeriods(
  documents: BusinessDocument[],
  ledger: LedgerEntry[],
): { years: string[]; quarters: string[]; months: string[] } {
  const yearSet = new Set<string>();
  const quarterSet = new Set<string>();
  const monthSet = new Set<string>();

  for (const d of documents) {
    if (d.date && d.date.length >= 7) {
      yearSet.add(d.date.slice(0, 4));
      monthSet.add(d.date.slice(0, 7));
      const q = getQuarterFromYmd(d.date);
      if (q) quarterSet.add(q);
    }
  }
  for (const l of ledger) {
    if (l.date && l.date.length >= 7) {
      yearSet.add(l.date.slice(0, 4));
      monthSet.add(l.date.slice(0, 7));
      const q = getQuarterFromYmd(l.date);
      if (q) quarterSet.add(q);
    }
  }

  return {
    years: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
    quarters: Array.from(quarterSet).sort((a, b) => b.localeCompare(a)),
    months: Array.from(monthSet).sort((a, b) => b.localeCompare(a)),
  };
}

function getCalendarYearSpanFactor(dates: string[]): number {
  const monthNums = Array.from(
    new Set(
      dates
        .map((d) => Number.parseInt(d.slice(5, 7), 10))
        .filter((m) => Number.isFinite(m) && m >= 1 && m <= 12),
    ),
  );
  if (monthNums.length === 0) return 12;
  const spanMonths = Math.max(
    1,
    Math.max(...monthNums) - Math.min(...monthNums) + 1,
  );
  return 12 / spanMonths;
}

export function calculateDashboardMetrics(
  documents: BusinessDocument[],
  ledger: LedgerEntry[],
  mode: BusinessMode,
  asOfDate: string = getTodayYmd(),
  period: PeriodFilter = { type: 'all' },
): DashboardMetrics {
  const periodDocs = documents.filter((d) => matchesPeriod(d.date, period));
  const periodLedger = ledger.filter((l) => matchesPeriod(l.date, period));

  const invoices = periodDocs.filter((d) => d.doc_type === 'INV');
  const quotations = periodDocs.filter((d) => d.doc_type === 'QT');
  const creditNotes = periodDocs.filter(
    (d) => d.doc_type === 'CN' && d.status !== 'Draft' && d.status !== 'Cancelled',
  );
  const draftInvoices = invoices.filter((d) => d.status === 'Draft');
  const recognizedInvoices = invoices.filter(
    (d) =>
      d.status === 'Submitted' ||
      d.status === 'Partial' ||
      d.status === 'Paid',
  );
  const recognizedDocIds = new Set(recognizedInvoices.map((d) => d.doc_id));
  const paidInvoices = recognizedInvoices.filter((d) => d.status === 'Paid');

  // Include standalone INCOME entries (e.g. imported directly from CSV Bridge without documents)
  const standaloneIncome = periodLedger.filter(
    (entry) =>
      entry.type === 'INCOME' &&
      (!entry.doc_ref || !recognizedDocIds.has(entry.doc_ref)),
  );
  const paidStandalone = standaloneIncome.filter((e) => e.status === 'Paid');
  const arStandalone = standaloneIncome.filter((e) => e.status === 'Submitted');

  // Credit Note totals in period
  const creditNoteTotal = round2(
    creditNotes.reduce((sum, cn) => sum + cn.gross_amount, 0),
  );
  const cnWhtTotal = round2(
    creditNotes.reduce((sum, cn) => sum + cn.wht_amount, 0),
  );
  const cnNetTotal = round2(
    creditNotes.reduce((sum, cn) => sum + cn.net_receivable, 0),
  );

  // Split each CN adjustment against unpaid AR on its source invoice first, then cash
  const docById = new Map(periodDocs.map((d) => [d.doc_id, d]));
  let cnReduceArGross = 0;
  let cnReduceArNet = 0;
  let cnReduceCashGross = 0;
  let cnReduceCashWht = 0;
  let cnReduceCashNet = 0;

  for (const cn of creditNotes) {
    const src = cn.source_inv_id ? docById.get(cn.source_inv_id) : undefined;
    if (src && (src.status === 'Submitted' || src.status === 'Partial')) {
      const rem = getDocumentPaymentProgress(src);
      const arCutGross = Math.min(cn.gross_amount, rem.remainingGross);
      const arCutNet = Math.min(cn.net_receivable, rem.remainingNet);
      cnReduceArGross += arCutGross;
      cnReduceArNet += arCutNet;
      cnReduceCashGross += cn.gross_amount - arCutGross;
      cnReduceCashNet += cn.net_receivable - arCutNet;
      cnReduceCashWht +=
        (cn.gross_amount - arCutGross) * (cn.wht_rate || 0);
    } else {
      cnReduceCashGross += cn.gross_amount;
      cnReduceCashWht += cn.wht_amount;
      cnReduceCashNet += cn.net_receivable;
    }
  }

  const recognizedRevenue = round2(
    recognizedInvoices.reduce((sum, d) => sum + d.gross_amount, 0) +
      standaloneIncome.reduce((sum, e) => sum + e.amount, 0) -
      creditNoteTotal,
  );
  const whtTotalRecognized = round2(
    recognizedInvoices.reduce((sum, d) => sum + d.wht_amount, 0) +
      standaloneIncome.reduce((sum, e) => sum + (e.wht_amount || 0), 0) -
      cnWhtTotal,
  );

  const invProgressList = recognizedInvoices.map((d) =>
    getDocumentPaymentProgress(d),
  );

  const cashGrossReceived = round2(
    invProgressList.reduce((sum, p) => sum + p.paidGross, 0) +
      paidStandalone.reduce((sum, e) => sum + e.amount, 0) -
      cnReduceCashGross,
  );
  const cashWhtDeducted = round2(
    invProgressList.reduce((sum, p) => sum + p.paidWht, 0) +
      paidStandalone.reduce((sum, e) => sum + (e.wht_amount || 0), 0) -
      cnReduceCashWht,
  );
  const cashNetReceived = round2(
    invProgressList.reduce((sum, p) => sum + p.paidNet, 0) +
      paidStandalone.reduce(
        (sum, e) => sum + (e.amount - (e.wht_amount || 0)),
        0,
      ) -
      cnReduceCashNet,
  );

  const accountsReceivableGross = round2(
    Math.max(
      0,
      invProgressList.reduce((sum, p) => sum + p.remainingGross, 0) +
        arStandalone.reduce((sum, e) => sum + e.amount, 0) -
        cnReduceArGross,
    ),
  );
  const accountsReceivableNet = round2(
    Math.max(
      0,
      invProgressList.reduce((sum, p) => sum + p.remainingNet, 0) +
        arStandalone.reduce(
          (sum, e) => sum + (e.amount - (e.wht_amount || 0)),
          0,
        ) -
        cnReduceArNet,
    ),
  );

  const gpFeeTotal = round2(
    recognizedInvoices.reduce((sum, d) => sum + (d.gp_fee || 0), 0),
  );
  const shippingTotal = round2(
    recognizedInvoices.reduce((sum, d) => sum + (d.shipping_cost || 0), 0),
  );
  const adSpendOrders = round2(
    recognizedInvoices.reduce((sum, d) => sum + (d.ad_spend || 0), 0),
  );
  const netRevenue = round2(
    recognizedRevenue - gpFeeTotal - shippingTotal - adSpendOrders,
  );
  const invCogs = recognizedInvoices.reduce(
    (sum, d) => sum + getDocumentCogs(d),
    0,
  );
  const cnRestoredCogs = creditNotes.reduce(
    (sum, cn) => sum + getDocumentCogs(cn),
    0,
  );
  const cogsTotal = round2(Math.max(0, invCogs - cnRestoredCogs));
  const grossProfit = round2(netRevenue - cogsTotal);

  const operatingExpenses = periodLedger.filter(
    (entry) =>
      entry.type === 'EXPENSE' &&
      !isSyntheticSummaryExpense(entry, recognizedDocIds),
  );
  const totalOpex = round2(
    operatingExpenses.reduce((sum, entry) => sum + entry.amount, 0),
  );

  const netProfitAccrual = round2(recognizedRevenue - totalOpex);
  const netProfitRetail = round2(grossProfit - totalOpex);
  const cashSurplusAfterOpex = round2(cashNetReceived - totalOpex);

  const outputVatTotal = round2(
    recognizedInvoices.reduce((sum, d) => sum + (d.vat_amount ?? 0), 0) -
      creditNotes.reduce((sum, cn) => sum + (cn.vat_amount ?? 0), 0),
  );
  const inputVatTotal = round2(
    operatingExpenses.reduce((sum, entry) => sum + (entry.vat_amount ?? 0), 0),
  );
  const netVatPayable = round2(outputVatTotal - inputVatTotal);

  // Void unused local variable check cleanly
  void cnNetTotal;

  // Calendar-year VAT 1.8M threshold calculation
  const allRecognizedInvoices = documents.filter(
    (d) =>
      d.doc_type === 'INV' &&
      (d.status === 'Submitted' ||
        d.status === 'Partial' ||
        d.status === 'Paid'),
  );
  const allCreditNotes = documents.filter(
    (d) => d.doc_type === 'CN' && d.status !== 'Draft' && d.status !== 'Cancelled',
  );
  const allRecognizedDocIds = new Set(
    allRecognizedInvoices.map((d) => d.doc_id),
  );
  const allStandaloneIncome = ledger.filter(
    (e) =>
      e.type === 'INCOME' &&
      (!e.doc_ref || !allRecognizedDocIds.has(e.doc_ref)),
  );
  const allOperatingExpenses = ledger.filter(
    (e) =>
      e.type === 'EXPENSE' &&
      !isSyntheticSummaryExpense(e, allRecognizedDocIds),
  );

  const defaultYear = asOfDate.slice(0, 4);
  const availableYears = getAvailablePeriods(
    allRecognizedInvoices,
    allStandaloneIncome,
  ).years;
  const targetYear =
    period.type !== 'all' && period.value
      ? period.value.slice(0, 4)
      : availableYears.includes(defaultYear) || availableYears.length === 0
        ? defaultYear
        : availableYears[0];

  const yearInvoices = allRecognizedInvoices.filter((d) =>
    d.date.startsWith(targetYear),
  );
  const yearCreditNotes = allCreditNotes.filter((d) =>
    d.date.startsWith(targetYear),
  );
  const yearStandaloneIncome = allStandaloneIncome.filter((e) =>
    e.date.startsWith(targetYear),
  );
  const yearOpexEntries = allOperatingExpenses.filter((e) =>
    e.date.startsWith(targetYear),
  );

  const yearRevenueActual = round2(
    yearInvoices.reduce((sum, d) => sum + d.gross_amount, 0) +
      yearStandaloneIncome.reduce((sum, e) => sum + e.amount, 0) -
      yearCreditNotes.reduce((sum, cn) => sum + cn.gross_amount, 0),
  );
  const yearRevFactor = getCalendarYearSpanFactor([
    ...yearInvoices.map((d) => d.date),
    ...yearStandaloneIncome.map((e) => e.date),
  ]);
  const annualProjectedRevenue = round2(yearRevenueActual * yearRevFactor);

  const yearOpexActual = round2(
    yearOpexEntries.reduce((sum, e) => sum + e.amount, 0),
  );
  const yearOpexFactor = getCalendarYearSpanFactor(
    yearOpexEntries.map((e) => e.date),
  );
  const annualProjectedOpex = round2(yearOpexActual * yearOpexFactor);

  const yearGp = round2(
    yearInvoices.reduce((sum, d) => sum + (d.gp_fee || 0), 0),
  );
  const yearShip = round2(
    yearInvoices.reduce((sum, d) => sum + (d.shipping_cost || 0), 0),
  );
  const yearAds = round2(
    yearInvoices.reduce((sum, d) => sum + (d.ad_spend || 0), 0),
  );
  const yearCogs = round2(
    Math.max(
      0,
      yearInvoices.reduce((sum, d) => sum + getDocumentCogs(d), 0) -
        yearCreditNotes.reduce((sum, cn) => sum + getDocumentCogs(cn), 0),
    ),
  );
  const annualProjectedNetProfit =
    mode === 'retail'
      ? round2(
          (yearRevenueActual - yearGp - yearShip - yearAds - yearCogs) *
            yearRevFactor -
            annualProjectedOpex,
        )
      : round2(annualProjectedRevenue - annualProjectedOpex);

  const vatProgressPct = round2(
    (annualProjectedRevenue / VAT_THRESHOLD_THB) * 100,
  );
  const vatRemaining = round2(
    Math.max(0, VAT_THRESHOLD_THB - annualProjectedRevenue),
  );
  const vatAlertLevel: DashboardMetrics['vatAlertLevel'] =
    vatProgressPct >= 100 ? 'danger' : vatProgressPct >= 85 ? 'warning' : 'safe';

  const revMap = new Map<string, number>();
  for (const doc of recognizedInvoices) {
    const key = doc.customer_name || doc.customer_id;
    revMap.set(key, round2((revMap.get(key) ?? 0) + doc.gross_amount));
  }
  for (const cn of creditNotes) {
    const key = cn.customer_name || cn.customer_id;
    revMap.set(
      key,
      round2(Math.max(0, (revMap.get(key) ?? 0) - cn.gross_amount)),
    );
  }
  for (const inc of standaloneIncome) {
    const key = inc.customer_id || inc.category || 'รายรับนำเข้า CSV';
    revMap.set(key, round2((revMap.get(key) ?? 0) + inc.amount));
  }
  const revenueByChannel: BreakdownBucket[] = Array.from(revMap.entries())
    .filter(([, amount]) => amount > 0)
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);

  const expMap = new Map<string, number>();
  for (const exp of operatingExpenses) {
    expMap.set(exp.category, round2((expMap.get(exp.category) ?? 0) + exp.amount));
  }
  const expenseByCategory: BreakdownBucket[] = Array.from(expMap.entries())
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);

  const itemAggMap = new Map<string, TopItemMetric>();
  for (const doc of recognizedInvoices) {
    const scale =
      doc.subtotal_before_discount && doc.subtotal_before_discount > 0
        ? doc.gross_amount / doc.subtotal_before_discount
        : 1;
    for (const line of doc.items) {
      const prev = itemAggMap.get(line.item_id) ?? {
        item_id: line.item_id,
        item_name: line.item_name,
        qty: 0,
        revenue: 0,
      };
      itemAggMap.set(line.item_id, {
        item_id: line.item_id,
        item_name: prev.item_name || line.item_name,
        qty: round2(prev.qty + (line.qty || 0)),
        revenue: round2(prev.revenue + (line.line_total || 0) * scale),
      });
    }
  }
  const topItems: TopItemMetric[] = Array.from(itemAggMap.values())
    .filter((it) => it.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const custAggMap = new Map<string, TopCustomerMetric>();
  for (const doc of recognizedInvoices) {
    const key = doc.customer_id || doc.customer_name;
    const prev = custAggMap.get(key) ?? {
      customer_id: doc.customer_id,
      customer_name: doc.customer_name || doc.customer_id,
      docCount: 0,
      revenue: 0,
    };
    custAggMap.set(key, {
      ...prev,
      docCount: prev.docCount + 1,
      revenue: round2(prev.revenue + doc.gross_amount),
    });
  }
  for (const cn of creditNotes) {
    const key = cn.customer_id || cn.customer_name;
    const prev = custAggMap.get(key);
    if (prev) {
      custAggMap.set(key, {
        ...prev,
        revenue: round2(Math.max(0, prev.revenue - cn.gross_amount)),
      });
    }
  }
  const topCustomers: TopCustomerMetric[] = Array.from(custAggMap.values())
    .filter((c) => c.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  return {
    businessMode: mode,
    asOfDate,
    totalDocuments: periodDocs.length,
    recognizedInvoiceCount: recognizedInvoices.length + standaloneIncome.length,
    paidInvoiceCount: paidInvoices.length + paidStandalone.length,
    draftInvoiceCount: draftInvoices.length,
    quotationCount: quotations.length,
    creditNoteCount: creditNotes.length,
    creditNoteTotal,
    recognizedRevenue,
    whtTotalRecognized,
    cashGrossReceived,
    cashWhtDeducted,
    cashNetReceived,
    accountsReceivableGross,
    accountsReceivableNet,
    gpFeeTotal,
    shippingTotal,
    adSpendOrders,
    netRevenue,
    cogsTotal,
    grossProfit,
    totalOpex,
    netProfitAccrual,
    netProfitRetail,
    cashSurplusAfterOpex,
    outputVatTotal,
    inputVatTotal,
    netVatPayable,
    annualProjectedRevenue,
    annualProjectedOpex,
    annualProjectedNetProfit,
    vatThreshold: VAT_THRESHOLD_THB,
    vatRemaining,
    vatProgressPct,
    vatAlertLevel,
    revenueByChannel,
    expenseByCategory,
    topItems,
    topCustomers,
  };
}
