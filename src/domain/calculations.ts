import type {
  BreakdownBucket,
  BusinessDocument,
  BusinessMode,
  DashboardMetrics,
  LedgerEntry,
} from '../types/solonexos';

export const VAT_THRESHOLD_THB = 1_800_000;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isSyntheticSummaryExpense(entry: LedgerEntry): boolean {
  if (entry.type !== 'EXPENSE') return false;
  return entry.doc_ref.startsWith('DED-') || entry.doc_ref.startsWith('COGS-');
}

export function getDocumentCogs(doc: BusinessDocument): number {
  return round2(
    doc.items.reduce((sum, line) => sum + (line.cost_price || 0) * line.qty, 0),
  );
}

export function getTodayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function calculateDashboardMetrics(
  documents: BusinessDocument[],
  ledger: LedgerEntry[],
  mode: BusinessMode,
  asOfDate: string = getTodayYmd(),
): DashboardMetrics {
  const invoices = documents.filter((d) => d.doc_type === 'INV');
  const quotations = documents.filter((d) => d.doc_type === 'QT');
  const draftInvoices = invoices.filter((d) => d.status === 'Draft');
  const recognizedInvoices = invoices.filter(
    (d) => d.status === 'Submitted' || d.status === 'Paid',
  );
  const paidInvoices = recognizedInvoices.filter((d) => d.status === 'Paid');
  const arInvoices = recognizedInvoices.filter((d) => d.status === 'Submitted');

  const recognizedRevenue = round2(
    recognizedInvoices.reduce((sum, d) => sum + d.gross_amount, 0),
  );
  const whtTotalRecognized = round2(
    recognizedInvoices.reduce((sum, d) => sum + d.wht_amount, 0),
  );

  const cashGrossReceived = round2(
    paidInvoices.reduce((sum, d) => sum + d.gross_amount, 0),
  );
  const cashWhtDeducted = round2(
    paidInvoices.reduce((sum, d) => sum + d.wht_amount, 0),
  );
  const cashNetReceived = round2(
    paidInvoices.reduce((sum, d) => sum + d.net_receivable, 0),
  );

  const accountsReceivableGross = round2(
    arInvoices.reduce((sum, d) => sum + d.gross_amount, 0),
  );
  const accountsReceivableNet = round2(
    arInvoices.reduce((sum, d) => sum + d.net_receivable, 0),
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

  const operatingExpenses = ledger.filter(
    (entry) => entry.type === 'EXPENSE' && !isSyntheticSummaryExpense(entry),
  );
  const totalOpex = round2(
    operatingExpenses.reduce((sum, entry) => sum + entry.amount, 0),
  );

  const netProfitAccrual = round2(recognizedRevenue - totalOpex);
  const netProfitRetail = round2(grossProfit - totalOpex);
  const cashSurplusAfterOpex = round2(cashNetReceived - totalOpex);

  // Annualize by distinct active months so single-month workshops scale x12 accurately
  // and multi-month live businesses use monthly average x12.
  const activeMonths = new Set(
    recognizedInvoices.map((d) => d.date.slice(0, 7)).filter(Boolean),
  );
  const monthFactor = activeMonths.size > 1 ? 12 / activeMonths.size : 12;

  const annualProjectedRevenue = round2(recognizedRevenue * monthFactor);
  const annualProjectedOpex = round2(totalOpex * monthFactor);
  const monthlyHeadlineProfit =
    mode === 'retail' ? netProfitRetail : netProfitAccrual;
  const annualProjectedNetProfit = round2(monthlyHeadlineProfit * monthFactor);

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
    totalDocuments: documents.length,
    recognizedInvoiceCount: recognizedInvoices.length,
    paidInvoiceCount: paidInvoices.length,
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
