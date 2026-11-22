import type {
  AlertSummary,
  BusinessDocument,
  BusinessMode,
  Item,
  LowStockAlert,
  NegativeMarginOrderAlert,
  OverdueInvoiceAlert,
} from '../types/solonexos';
import {
  getDocumentCogs,
  getDocumentPaymentProgress,
  getTodayYmd,
  round2,
} from './calculations';

export const OVERDUE_THRESHOLD_DAYS = 15;
export const OVERDUE_PAST_DUE_GRACE_DAYS = 7;

export function diffDaysYmd(laterYmd: string, earlierYmd: string): number {
  const [y1, m1, d1] = laterYmd.split('-').map(Number);
  const [y2, m2, d2] = earlierYmd.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((ms1 - ms2) / 86_400_000);
}

export function computeAlerts(
  documents: BusinessDocument[],
  items: Item[],
  asOfDate: string = getTodayYmd(),
  mode: BusinessMode = 'retail',
): AlertSummary {
  const overdueInvoices: OverdueInvoiceAlert[] = [];

  for (const doc of documents) {
    if (
      doc.doc_type !== 'INV' ||
      (doc.status !== 'Submitted' && doc.status !== 'Partial')
    ) {
      continue;
    }
    const progress = getDocumentPaymentProgress(doc);
    if (progress.remainingGross <= 0) continue;

    const daysOutstanding = diffDaysYmd(asOfDate, doc.date);
    const daysPastDue = diffDaysYmd(asOfDate, doc.due_date || doc.date);
    if (
      daysPastDue > 0 &&
      (daysPastDue > OVERDUE_PAST_DUE_GRACE_DAYS ||
        daysOutstanding > OVERDUE_THRESHOLD_DAYS)
    ) {
      overdueInvoices.push({
        doc_id: doc.doc_id,
        customer_id: doc.customer_id,
        customer_name: doc.customer_name,
        date: doc.date,
        due_date: doc.due_date,
        days_outstanding: daysOutstanding,
        days_past_due: daysPastDue,
        gross_amount: progress.remainingGross,
        net_receivable: progress.remainingNet,
      });
    }
  }

  overdueInvoices.sort(
    (a, b) =>
      b.days_past_due - a.days_past_due ||
      b.days_outstanding - a.days_outstanding,
  );
  const overdueTotalGross = round2(
    overdueInvoices.reduce((sum, inv) => sum + inv.gross_amount, 0),
  );

  const lowStockItems: LowStockAlert[] = items
    .filter(
      (item) =>
        item.item_type === 'Product' && item.current_stock <= item.reorder_point,
    )
    .map((item) => ({
      item_id: item.item_id,
      name: item.name,
      unit: item.unit,
      current_stock: item.current_stock,
      reorder_point: item.reorder_point,
      shortfall: Math.max(0, item.reorder_point - item.current_stock),
    }))
    .sort((a, b) => b.shortfall - a.shortfall);

  const negativeMarginOrders: NegativeMarginOrderAlert[] = [];
  for (const doc of documents) {
    if (
      doc.doc_type !== 'INV' ||
      (doc.status !== 'Submitted' &&
        doc.status !== 'Partial' &&
        doc.status !== 'Paid')
    ) {
      continue;
    }
    const hasRetailChannelCosts =
      (doc.gp_fee || 0) > 0 ||
      (doc.shipping_cost || 0) > 0 ||
      (doc.ad_spend || 0) > 0;
    if (mode === 'service' && !hasRetailChannelCosts) {
      continue;
    }

    const cogs = getDocumentCogs(doc);
    const netContribution = round2(
      doc.gross_amount -
        (doc.gp_fee || 0) -
        (doc.shipping_cost || 0) -
        (doc.ad_spend || 0) -
        cogs,
    );
    if (netContribution < 0) {
      negativeMarginOrders.push({
        doc_id: doc.doc_id,
        customer_id: doc.customer_id,
        customer_name: doc.customer_name,
        date: doc.date,
        gross_sales: doc.gross_amount,
        gp_fee: doc.gp_fee || 0,
        shipping_cost: doc.shipping_cost || 0,
        ad_spend: doc.ad_spend || 0,
        cogs,
        net_contribution: netContribution,
      });
    }
  }

  return {
    overdueInvoices,
    overdueTotalGross,
    lowStockItems,
    negativeMarginOrders,
    totalAlertCount:
      overdueInvoices.length +
      lowStockItems.length +
      negativeMarginOrders.length,
  };
}
