import type {
  BreakdownBucket,
  BusinessDocument,
  BusinessMode,
  DashboardMetrics,
  LedgerEntry,
  PeriodFilter,
} from '../types/solonexos';

export const VAT_THRESHOLD_THB = 1_800_000;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const ORDER_DEDUCTION_CATEGORIES = [
  'ค่าธรรมเนียมแพลตฟอร์ม',
  'ค่าธรรมเนียม/ขนส่ง/แอดออเดอร์',
  'ค่าจัดส่งสินค้า',
  'ค่าโฆษณารายออเดอร์',
  'ต้นทุนสินค้าที่ขาย',
];

export function isSyntheticSummaryExpense(
  entry: LedgerEntry,
  recognizedDocIds?: ReadonlySet<string>,
): boolean {
  if (entry.type !== 'EXPENSE') return false;
  if (
    entry.doc_ref.startsWith('DED-') ||
    entry.doc_ref.startsWith('COGS-') ||
    entry.doc_ref.startsWith('SUM-')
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

export function matchesPeriod(ymd: string, period: PeriodFilter): boolean {
  if (period.type === 'all' || !period.value) return true;
  return ymd.startsWith(period.value);
}

export function getAvailablePeriods(
  documents: BusinessDocument[],
  ledger: LedgerEntry[],
): { years: string[]; months: string[] } {
  const yearSet = new Set<string>();
  const monthSet = new Set<string>();

  for (const d of documents) {
    if (d.date && d.date.length >= 7) {
      yearSet.add(d.date.slice(0, 4));
      monthSet.add(d.date.slice(0, 7));
    }
  }
  for (const l of ledger) {
    if (l.date && l.date.length >= 7) {
      yearSet.add(l.date.slice(0, 4));
      monthSet.add(l.date.slice(0, 7));
    }
  }

  return {
    years: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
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
  const draftInvoices = invoices.filter((d) => d.status === 'Draft');
  const recognizedInvoices = invoices.filter(
    (d) => d.status === 'Submitted' || d.status === 'Paid',
  );
  const recognizedDocIds = new Set(recognizedInvoices.map((d) => d.doc_id));
  const paidInvoices = recognizedInvoices.filter((d) => d.status === 'Paid');
  const arInvoices = recognizedInvoices.filter((d) => d.status === 'Submitted');

  // Include standalone INCOME entries (e.g. imported directly from CSV Bridge without documents)
  const standaloneIncome = periodLedger.filter(
    (entry) =>
      entry.type === 'INCOME' &&
      (!entry.doc_ref || !recognizedDocIds.has(entry.doc_ref)),
  );
  const paidStandalone = standaloneIncome.filter((e) => e.status === 'Paid');
  const arStandalone = standaloneIncome.filter((e) => e.status === 'Submitted');

  const recognizedRevenue = round2(
    recognizedInvoices.reduce((sum, d) => sum + d.gross_amount, 0) +
      standaloneIncome.reduce((sum, e) => sum + e.amount, 0),
  );
  const whtTotalRecognized = round2(
    recognizedInvoices.reduce((sum, d) => sum + d.wht_amount, 0) +
      standaloneIncome.reduce((sum, e) => sum + (e.wht_amount || 0), 0),
  );

  const cashGrossReceived = round2(
    paidInvoices.reduce((sum, d) => sum + d.gross_amount, 0) +
      paidStandalone.reduce((sum, e) => sum + e.amount, 0),
  );
  const cashWhtDeducted = round2(
    paidInvoices.reduce((sum, d) => sum + d.wht_amount, 0) +
      paidStandalone.reduce((sum, e) => sum + (e.wht_amount || 0), 0),
  );
  const cashNetReceived = round2(
    paidInvoices.reduce((sum, d) => sum + d.net_receivable, 0) +
      paidStandalone.reduce(
        (sum, e) => sum + (e.amount - (e.wht_amount || 0)),
        0,
      ),
  );

  const accountsReceivableGross = round2(
    arInvoices.reduce((sum, d) => sum + d.gross_amount, 0) +
      arStandalone.reduce((sum, e) => sum + e.amount, 0),
  );
  const accountsReceivableNet = round2(
    arInvoices.reduce((sum, d) => sum + d.net_receivable, 0) +
      arStandalone.reduce(
        (sum, e) => sum + (e.amount - (e.wht_amount || 0)),
        0,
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
  const cogsTotal = round2(
    recognizedInvoices.reduce((sum, d) => sum + getDocumentCogs(d), 0),
  );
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

  // Calendar-year VAT 1.8M threshold calculation (never averages multiple years together)
  const allRecognizedInvoices = documents.filter(
    (d) =>
      d.doc_type === 'INV' &&
      (d.status === 'Submitted' || d.status === 'Paid'),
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
  const yearStandaloneIncome = allStandaloneIncome.filter((e) =>
    e.date.startsWith(targetYear),
  );
  const yearOpexEntries = allOperatingExpenses.filter((e) =>
    e.date.startsWith(targetYear),
  );

  const yearRevenueActual = round2(
    yearInvoices.reduce((sum, d) => sum + d.gross_amount, 0) +
      yearStandaloneIncome.reduce((sum, e) => sum + e.amount, 0),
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
    yearInvoices.reduce((sum, d) => sum + getDocumentCogs(d), 0),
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
  for (const inc of standaloneIncome) {
    const key = inc.customer_id || inc.category || 'รายรับนำเข้า CSV';
    revMap.set(key, round2((revMap.get(key) ?? 0) + inc.amount));
  }
  const revenueByChannel: BreakdownBucket[] = Array.from(revMap.entries())
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);

  const expMap = new Map<string, number>();
  for (const exp of operatingExpenses) {
    expMap.set(exp.category, round2((expMap.get(exp.category) ?? 0) + exp.amount));
  }
  const expenseByCategory: BreakdownBucket[] = Array.from(expMap.entries())
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);

  return {
    businessMode: mode,
    asOfDate,
    totalDocuments: periodDocs.length,
    recognizedInvoiceCount: recognizedInvoices.length + standaloneIncome.length,
    paidInvoiceCount: paidInvoices.length + paidStandalone.length,
    draftInvoiceCount: draftInvoices.length,
    quotationCount: quotations.length,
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
    annualProjectedRevenue,
    annualProjectedOpex,
    annualProjectedNetProfit,
    vatThreshold: VAT_THRESHOLD_THB,
    vatRemaining,
    vatProgressPct,
    vatAlertLevel,
    revenueByChannel,
    expenseByCategory,
  };
}
