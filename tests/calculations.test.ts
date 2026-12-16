import { describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import {
  calculateDashboardMetrics,
  getAvailablePeriods,
  getQuarterFromYmd,
  matchesPeriod,
} from '../src/domain/calculations';
import { computeAlerts } from '../src/domain/alerts';
import {
  planCreditNote,
  planRecordPayment,
  recalculateDocumentTotals,
} from '../src/domain/documentLifecycle';
import type { BusinessDocument, LedgerEntry } from '../src/types/solonexos';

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
    caseA.settings.businessMode,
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
    caseB.settings.businessMode,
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

  it('excludes synthetic CSV summary DED-/COGS-/SUM- rows so OpEx stays 20,000', () => {
    const withSynthetic: LedgerEntry[] = [
      ...caseB.ledger,
      {
        entry_id: 'LED-B2701-DED-01',
        date: '2027-01-31',
        type: 'EXPENSE',
        category: 'ค่าธรรมเนียมแพลตฟอร์ม (GP Fee)',
        doc_ref: 'DED-B2701-GP',
        customer_id: '',
        description: 'Summary GP Fee',
        amount: 6618,
        wht_amount: 0,
        status: 'Paid',
        note: '',
      },
      {
        entry_id: 'LED-B2701-SUM-01',
        date: '2027-01-31',
        type: 'EXPENSE',
        category: 'ต้นทุนสินค้าที่ขาย (COGS)',
        doc_ref: 'SUM-B2701-COGS',
        customer_id: '',
        description: 'Classroom Lite Summary COGS',
        amount: 66930,
        wht_amount: 0,
        status: 'Paid',
        note: '',
      },
      {
        entry_id: 'EXP-DED-ORD-B2701-01',
        date: '2027-01-02',
        type: 'EXPENSE',
        category: 'ค่าธรรมเนียม/ขนส่ง/แอดออเดอร์',
        doc_ref: 'ORD-B2701-01',
        customer_id: '',
        description: 'Per-order deduction created by Classroom Lite',
        amount: 2864,
        wht_amount: 0,
        status: 'Paid',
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

describe('Sprint P0 Regression: Period Filter, Multi-Year VAT, Standalone CSV Income & Due-Date Overdue', () => {
  it('counts standalone CSV-imported ledger INCOME on Dashboard when documents is empty [B7]', () => {
    const caseA = createCaseASeed();
    const metrics = calculateDashboardMetrics(
      [],
      caseA.ledger,
      'service',
      '2027-01-31',
    );
    expect(metrics.recognizedInvoiceCount).toBe(11);
    expect(metrics.recognizedRevenue).toBe(118500);
    expect(metrics.whtTotalRecognized).toBe(3060);
    expect(metrics.cashNetReceived).toBe(82945);
    expect(metrics.accountsReceivableGross).toBe(33500);
    expect(metrics.totalOpex).toBe(24900);
    expect(metrics.netProfitAccrual).toBe(93600);
  });

  it('uses calendar-year month span (Jan+Dec = 1x, no 6x inflation) and isolates prior year VAT [H4]', () => {
    const docs: BusinessDocument[] = [
      {
        doc_id: 'INV-2026',
        doc_type: 'INV',
        date: '2026-12-15',
        due_date: '2026-12-22',
        customer_id: 'C1',
        customer_name: 'Old Co',
        items: [{ item_id: 'S1', item_name: 'Svc', qty: 1, unit_price: 500000, cost_price: 0, line_total: 500000 }],
        gross_amount: 500000,
        wht_rate: 0,
        wht_amount: 0,
        net_receivable: 500000,
        gp_fee: 0,
        shipping_cost: 0,
        ad_spend: 0,
        status: 'Paid',
        paid_date: '2026-12-20',
        stock_deducted: false,
      },
      {
        doc_id: 'INV-2027-01',
        doc_type: 'INV',
        date: '2027-01-10',
        due_date: '2027-01-17',
        customer_id: 'C1',
        customer_name: 'Client A',
        items: [{ item_id: 'S1', item_name: 'Svc', qty: 1, unit_price: 200000, cost_price: 0, line_total: 200000 }],
        gross_amount: 200000,
        wht_rate: 0,
        wht_amount: 0,
        net_receivable: 200000,
        gp_fee: 0,
        shipping_cost: 0,
        ad_spend: 0,
        status: 'Paid',
        paid_date: '2027-01-11',
        stock_deducted: false,
      },
      {
        doc_id: 'INV-2027-12',
        doc_type: 'INV',
        date: '2027-12-10',
        due_date: '2027-12-17',
        customer_id: 'C1',
        customer_name: 'Client A',
        items: [{ item_id: 'S1', item_name: 'Svc', qty: 1, unit_price: 200000, cost_price: 0, line_total: 200000 }],
        gross_amount: 200000,
        wht_rate: 0,
        wht_amount: 0,
        net_receivable: 200000,
        gp_fee: 0,
        shipping_cost: 0,
        ad_spend: 0,
        status: 'Paid',
        paid_date: '2027-12-11',
        stock_deducted: false,
      },
    ];

    const year2027 = calculateDashboardMetrics(
      docs,
      [],
      'service',
      '2027-12-31',
      { type: 'year', value: '2027' },
    );
    expect(year2027.recognizedRevenue).toBe(400000);
    // Span from month 01 to 12 = 12 months -> 400,000 * (12/12) = 400,000 (NOT 2,400,000!)
    expect(year2027.annualProjectedRevenue).toBe(400000);

    const jan2027 = calculateDashboardMetrics(
      docs,
      [],
      'service',
      '2027-12-31',
      { type: 'month', value: '2027-01' },
    );
    expect(jan2027.recognizedRevenue).toBe(200000);
    // Calendar-year VAT projection still tracks full 2027 annual pace (400,000)
    expect(jan2027.annualProjectedRevenue).toBe(400000);
  });

  it('respects due_date so 30-day credit invoices are NOT falsely flagged on day 16 [H4]', () => {
    const creditDoc: BusinessDocument = {
      doc_id: 'INV-30D',
      doc_type: 'INV',
      date: '2027-01-01',
      due_date: '2027-01-31',
      customer_id: 'C1',
      customer_name: 'Credit Client',
      items: [{ item_id: 'S1', item_name: 'Svc', qty: 1, unit_price: 10000, cost_price: 0, line_total: 10000 }],
      gross_amount: 10000,
      wht_rate: 0,
      wht_amount: 0,
      net_receivable: 10000,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Submitted',
      paid_date: '',
      stock_deducted: false,
    };

    const beforeDue = computeAlerts([creditDoc], [], '2027-01-20', 'service');
    expect(beforeDue.overdueInvoices).toHaveLength(0);

    const pastDue = computeAlerts([creditDoc], [], '2027-02-08', 'service');
    expect(pastDue.overdueInvoices).toHaveLength(1);
    expect(pastDue.overdueInvoices[0].days_past_due).toBe(8);
  });

  it('reconciles Partial deposits, Credit Notes, Overdue AR reduction & zero CN OpEx double-counting', () => {
    const caseA = createCaseASeed();
    const inv05 = caseA.documents.find((d) => d.doc_id === 'INV-A2701-05')!;
    const payPlan = planRecordPayment(
      inv05,
      caseA.ledger,
      caseA.ledger.map((e) => e.entry_id),
      {
        amountGross: 5000,
        date: '2027-01-31',
        method: 'PromptPay QR',
        note: 'มัดจำบางส่วน',
      },
    );

    const docsAfterPay = caseA.documents.map((d) =>
      d.doc_id === 'INV-A2701-05' ? payPlan.updatedDoc : d,
    );
    const ledgerAfterPay = [
      ...caseA.ledger.map(
        (e) =>
          payPlan.updatedLedgerEntries.find((u) => u.entry_id === e.entry_id) ??
          e,
      ),
      ...payPlan.newLedgerEntries,
    ];

    const mPay = calculateDashboardMetrics(
      docsAfterPay,
      ledgerAfterPay,
      caseA.settings.businessMode,
      caseA.settings.demoAsOfDate,
    );
    expect(mPay.cashGrossReceived).toBe(90000);
    expect(mPay.accountsReceivableGross).toBe(28500);
    expect(mPay.recognizedRevenue).toBe(118500);

    const aPay = computeAlerts(
      docsAfterPay,
      caseA.items,
      caseA.settings.demoAsOfDate,
      caseA.settings.businessMode,
    );
    expect(aPay.overdueInvoices.map((i) => i.doc_id)).toEqual([
      'INV-A2701-02',
      'INV-A2701-05',
    ]);
    expect(aPay.overdueTotalGross).toBe(16500);

    // Issue 2,000 Credit Note against Paid INV-A2701-01
    const inv01 = docsAfterPay.find((d) => d.doc_id === 'INV-A2701-01')!;
    const cnPlan = planCreditNote(
      inv01,
      caseA.items,
      docsAfterPay.map((d) => d.doc_id),
      caseA.stockLedger.map((m) => m.move_id),
      ledgerAfterPay.map((e) => e.entry_id),
      {
        date: '2027-01-31',
        amountGross: 2000,
        reason: 'ลดราคาพิเศษ',
        restockItems: false,
      },
    );

    const mCn = calculateDashboardMetrics(
      [...docsAfterPay, cnPlan.creditNoteDoc],
      [...ledgerAfterPay, cnPlan.ledgerEntry],
      caseA.settings.businessMode,
      caseA.settings.demoAsOfDate,
    );
    expect(mCn.creditNoteCount).toBe(1);
    expect(mCn.creditNoteTotal).toBe(2000);
    expect(mCn.recognizedRevenue).toBe(116500);
    expect(mCn.totalOpex).toBe(24900);
  });

  it('supports quarterly period filters and computes Top 5 items & customers (with discount proration)', () => {
    expect(getQuarterFromYmd('2027-01-31')).toBe('2027-Q1');
    expect(getQuarterFromYmd('2027-04-01')).toBe('2027-Q2');
    expect(getQuarterFromYmd('2027-09-30')).toBe('2027-Q3');
    expect(getQuarterFromYmd('2027-12-15')).toBe('2027-Q4');

    expect(matchesPeriod('2027-03-10', { type: 'quarter', value: '2027-Q1' })).toBe(true);
    expect(matchesPeriod('2027-04-01', { type: 'quarter', value: '2027-Q1' })).toBe(false);

    const caseB = createCaseBSeed();
    const discountedInv = recalculateDocumentTotals({
      ...caseB.documents[0],
      doc_id: 'ORD-Q2-DISC',
      date: '2027-05-10',
      due_date: '2027-05-10',
      customer_id: 'CUST-B01',
      customer_name: 'TikTok Shop',
      items: [
        {
          item_id: 'SKU-01',
          item_name: 'ผ้าขาวม้าทอมือพรีเมียม',
          qty: 2,
          unit_price: 500,
          cost_price: 200,
          line_total: 1000,
        },
      ],
      discount_type: 'percent',
      discount_value: 20,
      status: 'Paid',
      paid_date: '2027-05-10',
    });

    const docs = [...caseB.documents, discountedInv];
    const periods = getAvailablePeriods(docs, caseB.ledger);
    expect(periods.quarters).toEqual(['2027-Q2', '2027-Q1']);

    const q2Metrics = calculateDashboardMetrics(
      docs,
      caseB.ledger,
      'retail',
      '2027-05-31',
      { type: 'quarter', value: '2027-Q2' },
    );
    expect(q2Metrics.recognizedRevenue).toBe(800);
    expect(q2Metrics.topItems).toHaveLength(1);
    expect(q2Metrics.topItems[0]).toEqual({
      item_id: 'SKU-01',
      item_name: 'ผ้าขาวม้าทอมือพรีเมียม',
      qty: 2,
      revenue: 800,
    });
    expect(q2Metrics.topCustomers).toHaveLength(1);
    expect(q2Metrics.topCustomers[0]).toEqual({
      customer_id: 'CUST-B01',
      customer_name: 'TikTok Shop',
      docCount: 1,
      revenue: 800,
    });

    const allMetrics = calculateDashboardMetrics(
      docs,
      caseB.ledger,
      'retail',
      '2027-05-31',
    );
    expect(allMetrics.topItems.length).toBeLessThanOrEqual(5);
    expect(allMetrics.topItems.length).toBeGreaterThan(0);
    expect(allMetrics.topItems[0].revenue).toBeGreaterThanOrEqual(
      allMetrics.topItems[allMetrics.topItems.length - 1].revenue,
    );
    expect(allMetrics.topCustomers.length).toBeLessThanOrEqual(5);
    expect(allMetrics.topCustomers[0].revenue).toBeGreaterThanOrEqual(
      allMetrics.topCustomers[allMetrics.topCustomers.length - 1].revenue,
    );
  });
});
