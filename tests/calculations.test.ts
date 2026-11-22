import { describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import { calculateDashboardMetrics } from '../src/domain/calculations';
import { computeAlerts } from '../src/domain/alerts';

describe('Case A: KKN Solo Studio (Service Mode) Reconciliation', () => {
  const caseA = createCaseASeed();
  const metrics = calculateDashboardMetrics(
    caseA.documents,
    caseA.ledger,
    caseA.settings.businessMode,
    caseA.settings.demoAsOfDate,
  );
  const alerts = computeAlerts(
    caseA.documents,
    caseA.items,
    caseA.settings.demoAsOfDate,
  );

  it('reconciles exact recognized counts & excludes Draft INV-A2701-12', () => {
    expect(metrics.totalDocuments).toBe(12);
    expect(metrics.recognizedInvoiceCount).toBe(11);
    expect(metrics.paidInvoiceCount).toBe(8);
    expect(metrics.draftInvoiceCount).toBe(1);
  });

  it('reconciles exact Accrual vs Cash, WHT, AR, OpEx & Net Profit', () => {
    expect(metrics.recognizedRevenue).toBe(118500);
    expect(metrics.whtTotalRecognized).toBe(3060);
    expect(metrics.cashGrossReceived).toBe(85000);
    expect(metrics.cashWhtDeducted).toBe(2055);
    expect(metrics.cashNetReceived).toBe(82945);
    expect(metrics.accountsReceivableGross).toBe(33500);
    expect(metrics.accountsReceivableNet).toBe(32495);
    expect(metrics.totalOpex).toBe(24900);
    expect(metrics.netProfitAccrual).toBe(93600);
    expect(metrics.cashSurplusAfterOpex).toBe(58045);
    expect(metrics.annualProjectedRevenue).toBe(1422000);
    expect(metrics.annualProjectedOpex).toBe(298800);
    expect(metrics.annualProjectedNetProfit).toBe(1123200);
    expect(metrics.vatAlertLevel).toBe('safe');
  });

  it('flags exact Overdue >15 days invoices (INV-A2701-02 & INV-A2701-05 = 21,500)', () => {
    expect(alerts.overdueInvoices).toHaveLength(2);
    expect(alerts.overdueInvoices.map((i) => i.doc_id)).toEqual([
      'INV-A2701-02',
      'INV-A2701-05',
    ]);
    expect(alerts.overdueTotalGross).toBe(21500);
    expect(alerts.lowStockItems).toHaveLength(0);
    expect(alerts.negativeMarginOrders).toHaveLength(0);
  });
});

describe('Case B: Isan Craft & Snack (Retail Mode) Reconciliation', () => {
  const caseB = createCaseBSeed();
  const metrics = calculateDashboardMetrics(
    caseB.documents,
    caseB.ledger,
    caseB.settings.businessMode,
    caseB.settings.demoAsOfDate,
  );
  const alerts = computeAlerts(
    caseB.documents,
    caseB.items,
    caseB.settings.demoAsOfDate,
  );

  it('reconciles exact 5-Layer E-Commerce P&L and VAT 1.8M proximity', () => {
    expect(metrics.recognizedInvoiceCount).toBe(15);
    expect(metrics.recognizedRevenue).toBe(144630);
    expect(metrics.cashGrossReceived).toBe(129880);
    expect(metrics.accountsReceivableGross).toBe(14750);
    expect(metrics.gpFeeTotal).toBe(6618);
    expect(metrics.shippingTotal).toBe(9915);
    expect(metrics.adSpendOrders).toBe(11060);
    expect(metrics.netRevenue).toBe(117037);
    expect(metrics.cogsTotal).toBe(66930);
    expect(metrics.grossProfit).toBe(50107);
    expect(metrics.totalOpex).toBe(20000);
    expect(metrics.netProfitRetail).toBe(30107);
    expect(metrics.annualProjectedRevenue).toBe(1735560);
    expect(metrics.vatRemaining).toBe(64440);
    expect(metrics.annualProjectedNetProfit).toBe(361284);
    expect(metrics.vatAlertLevel).toBe('warning');
  });

  it('excludes synthetic CSV summary DED-/COGS- rows so OpEx stays 20,000', () => {
    const withSynthetic = [
      ...caseB.ledger,
      {
        entry_id: 'LED-B2701-DED-01',
        date: '2027-01-31',
        type: 'EXPENSE' as const,
        category: 'ค่าธรรมเนียมแพลตฟอร์ม (GP Fee)',
        doc_ref: 'DED-B2701-GP',
        customer_id: '',
        description: 'Summary GP Fee',
        amount: 6618,
        wht_amount: 0,
        status: 'Paid' as const,
        note: '',
      },
      {
        entry_id: 'LED-B2701-COGS-01',
        date: '2027-01-31',
        type: 'EXPENSE' as const,
        category: 'ต้นทุนสินค้าที่ขาย (COGS)',
        doc_ref: 'COGS-B2701',
        customer_id: '',
        description: 'Summary COGS',
        amount: 66930,
        wht_amount: 0,
        status: 'Paid' as const,
        note: '',
      },
    ];
    const m2 = calculateDashboardMetrics(
      caseB.documents,
      withSynthetic,
      caseB.settings.businessMode,
      caseB.settings.demoAsOfDate,
    );
    expect(m2.totalOpex).toBe(20000);
    expect(m2.netProfitRetail).toBe(30107);
  });

  it('flags exact Low Stock (SKU-02, SKU-04) and Negative Margin Orders (05, 13)', () => {
    expect(alerts.lowStockItems.map((i) => i.item_id).sort()).toEqual([
      'SKU-02',
      'SKU-04',
    ]);
    expect(alerts.negativeMarginOrders.map((o) => o.doc_id)).toEqual([
      'ORD-B2701-05',
      'ORD-B2701-13',
    ]);
    expect(alerts.negativeMarginOrders[0].net_contribution).toBe(-780);
    expect(alerts.negativeMarginOrders[1].net_contribution).toBe(-670);
    expect(alerts.overdueInvoices).toHaveLength(0);
  });
});
