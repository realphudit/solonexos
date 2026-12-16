import { describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import {
  calculateDashboardMetrics,
  getDocumentPaymentProgress,
} from '../src/domain/calculations';
import {
  planCreditNote,
  planDocumentSubmission,
  planRecordPayment,
  recalculateDocumentTotals,
} from '../src/domain/documentLifecycle';
import { UTF8_BOM } from '../src/domain/csvBridge';
import {
  buildETaxSummaryJson,
  buildPp30Report,
  buildRdPrepFilename,
  buildWht50TawiSummary,
  buildWhtPayableSummary,
  calculateThaiPitProgressiveTax,
  estimateThaiPersonalIncomeTax,
  exportPp30InputVatCsv,
  exportPp30OutputVatCsv,
  exportRdPrepWhtTxt,
  exportWht50TawiCsv,
  exportWhtPayableCsv,
  generateNextWhtCertNo,
} from '../src/domain/thaiTaxReports';
import type { BusinessDocument, LedgerEntry } from '../src/types/solonexos';

describe('VAT 7% Document Math, PP.30, 50 Tawi & Thai PIT (PND 90/94)', () => {
  it('computes VAT 7% + WHT 3% on pre-VAT base, 50/50 Partial payments, and VAT Credit Note', () => {
    const draftVat = recalculateDocumentTotals({
      doc_id: 'INV-VAT-01',
      doc_type: 'INV',
      date: '2027-01-15',
      due_date: '2027-01-22',
      customer_id: 'CUST-A01',
      customer_name: 'บริษัท ขอนแก่น ฟู้ดเทค จำกัด',
      items: [
        {
          item_id: 'SRV-01',
          item_name: 'บริการที่ปรึกษา',
          qty: 1,
          unit_price: 10000,
          cost_price: 0,
          line_total: 10000,
        },
      ],
      vat_rate: 0.07,
      wht_rate: 0.03,
      gp_fee: 0,
      shipping_cost: 0,
      ad_spend: 0,
      status: 'Draft',
      paid_date: '',
      stock_deducted: false,
    });

    expect(draftVat.gross_amount).toBe(10000);
    expect(draftVat.vat_rate).toBe(0.07);
    expect(draftVat.vat_amount).toBe(700);
    expect(draftVat.grand_total).toBe(10700);
    expect(draftVat.wht_amount).toBe(300); // 3% of pre-VAT 10,000 (NOT 10,700)
    expect(draftVat.net_receivable).toBe(10400);

    const caseA = createCaseASeed();
    const subPlan = planDocumentSubmission(draftVat, caseA.items, [], []);
    const pay1 = planRecordPayment(
      subPlan.updatedDoc,
      [subPlan.ledgerEntry!],
      ['LED-01'],
      {
        amountGross: 5000,
        date: '2027-01-16',
        method: 'PromptPay QR',
      },
    );
    expect(pay1.updatedDoc.status).toBe('Partial');
    expect(pay1.updatedDoc.payments?.[0].amount_gross).toBe(5000);
    expect(pay1.updatedDoc.payments?.[0].vat_amount).toBe(350);
    expect(pay1.updatedDoc.payments?.[0].wht_amount).toBe(150);
    expect(pay1.updatedDoc.payments?.[0].amount_net).toBe(5200);

    const prog1 = getDocumentPaymentProgress(pay1.updatedDoc);
    expect(prog1.paidVat).toBe(350);
    expect(prog1.remainingVat).toBe(350);
    expect(prog1.remainingNet).toBe(5200);

    const pay2 = planRecordPayment(
      pay1.updatedDoc,
      [
        ...pay1.updatedLedgerEntries,
        ...pay1.newLedgerEntries,
      ],
      ['LED-01', 'LED-PAY-01'],
      {
        amountGross: 5000,
        date: '2027-01-20',
        method: 'โอนเงิน',
      },
    );
    expect(pay2.updatedDoc.status).toBe('Paid');
    expect(pay2.updatedDoc.paid_vat_amount).toBe(700);
    expect(pay2.updatedDoc.payments?.[1].amount_net).toBe(5200);

    const cnPlan = planCreditNote(pay2.updatedDoc, [], [], [], [], {
      date: '2027-01-25',
      amountGross: 2000,
      reason: 'ส่วนลดหลังการขาย',
      restockItems: false,
    });
    expect(cnPlan.creditNoteDoc.gross_amount).toBe(2000);
    expect(cnPlan.creditNoteDoc.vat_amount).toBe(140);
    expect(cnPlan.creditNoteDoc.grand_total).toBe(2140);
    expect(cnPlan.creditNoteDoc.wht_amount).toBe(60);
    expect(cnPlan.creditNoteDoc.net_receivable).toBe(2080);
  });

  it('builds PP.30 Output/Input VAT report, CSV exports & e-Tax Summary JSON cleanly', () => {
    const caseA = createCaseASeed();
    const vatInv: BusinessDocument = {
      ...recalculateDocumentTotals({
        doc_id: 'INV-VAT-99',
        doc_type: 'INV',
        date: '2027-01-28',
        due_date: '2027-02-04',
        customer_id: 'CUST-A01',
        customer_name: 'บริษัท ขอนแก่น ฟู้ดเทค จำกัด',
        items: [
          {
            item_id: 'SRV-01',
            item_name: 'วางระบบ ERP',
            qty: 1,
            unit_price: 10000,
            cost_price: 0,
            line_total: 10000,
          },
        ],
        vat_rate: 0.07,
        wht_rate: 0.03,
        gp_fee: 0,
        shipping_cost: 0,
        ad_spend: 0,
        status: 'Submitted',
        paid_date: '',
        stock_deducted: false,
      }),
    };
    const cnVat = planCreditNote(vatInv, caseA.items, [], [], [], {
      date: '2027-01-29',
      amountGross: 2000,
      reason: 'ลดราคาบริการ',
      restockItems: false,
    }).creditNoteDoc;

    const inputVatExpense: LedgerEntry = {
      entry_id: 'LED-EXP-VAT-01',
      date: '2027-01-20',
      type: 'EXPENSE',
      category: 'ซอฟต์แวร์และ AI Tools',
      doc_ref: 'TIV-2027-001',
      customer_id: '',
      description: 'เช่า Server + VAT',
      amount: 3000,
      wht_amount: 0,
      status: 'Paid',
      note: 'มีใบกำกับภาษีซื้อ',
      vat_amount: 210,
      vendor_name: 'Thai Cloud Co., Ltd.',
      vendor_tax_id: '0105560000123',
      tax_invoice_no: 'TIV-2027-001',
    };

    const vatDataset = {
      ...caseA,
      settings: { ...caseA.settings, vatRegistered: true, branchCode: '00000' },
      documents: [...caseA.documents, vatInv, cnVat],
      ledger: [...caseA.ledger, inputVatExpense],
    };

    const pp30 = buildPp30Report(vatDataset, '2027-01');
    expect(pp30.totalSalesBase).toBe(8000);
    expect(pp30.outputVat).toBe(560);
    expect(pp30.totalPurchaseBase).toBe(3000);
    expect(pp30.inputVat).toBe(210);
    expect(pp30.netVatPayable).toBe(350);
    expect(pp30.isCreditCarryForward).toBe(false);

    const metrics = calculateDashboardMetrics(
      vatDataset.documents,
      vatDataset.ledger,
      'service',
      '2027-01-31',
    );
    expect(metrics.outputVatTotal).toBe(560);
    expect(metrics.inputVatTotal).toBe(210);
    expect(metrics.netVatPayable).toBe(350);

    expect(exportPp30OutputVatCsv(pp30).startsWith(UTF8_BOM)).toBe(true);
    expect(exportPp30InputVatCsv(pp30).startsWith(UTF8_BOM)).toBe(true);

    const eTaxJson = JSON.parse(buildETaxSummaryJson(vatDataset, '2027-01'));
    expect(eTaxJson.schemaVersion).toBe('solonexos-etax-bridge/1.0');
    expect(eTaxJson.isLegallySignedETax).toBe(false);
    expect(eTaxJson.pp30Summary.netVatPayable).toBe(350);
  });

  it('tracks 50 Tawi WHT receivables accurately on Case A (3,060 THB)', () => {
    const caseA = createCaseASeed();
    const firstWhtDocId = caseA.documents.find((d) => d.wht_amount > 0 && d.status !== 'Draft')!.doc_id;
    const withOneReceived = {
      ...caseA,
      documents: caseA.documents.map((d) =>
        d.doc_id === firstWhtDocId
          ? { ...d, wht_cert_received: true, wht_cert_no: 'WHT-69-001' }
          : d,
      ),
    };

    const summary = buildWht50TawiSummary(withOneReceived, '2027');
    expect(summary.totalWhtAmount).toBe(3060);
    expect(summary.collectedCount).toBe(1);
    expect(summary.pendingCount).toBe(summary.rows.length - 1);
    expect(exportWht50TawiCsv(summary).startsWith(UTF8_BOM)).toBe(true);
  });

  it('computes Thai progressive PIT brackets and Flat vs Actual deductions for PND 90/94', () => {
    expect(calculateThaiPitProgressiveTax(0)).toBe(0);
    expect(calculateThaiPitProgressiveTax(150_000)).toBe(0);
    expect(calculateThaiPitProgressiveTax(300_000)).toBe(7500);
    expect(calculateThaiPitProgressiveTax(500_000)).toBe(27500);
    expect(calculateThaiPitProgressiveTax(1_000_000)).toBe(115000);

    const caseA = createCaseASeed();
    const pitA = estimateThaiPersonalIncomeTax(caseA, '2027', {
      incomeSection: '40(2)',
    });
    expect(pitA.annualGrossIncome).toBe(118500);
    expect(pitA.flat.expenseDeduction).toBe(59250);
    expect(pitA.flat.netTaxableIncome).toBe(0);
    expect(pitA.flat.netTaxPayable).toBe(-3060);
    expect(pitA.pnd94.applicable).toBe(false);

    const caseB = createCaseBSeed();
    const pitB = estimateThaiPersonalIncomeTax(caseB, '2027', {
      incomeSection: '40(8)',
    });
    expect(pitB.annualGrossIncome).toBe(144630);
    expect(pitB.actualDeductibleExpenses).toBe(114523);
    expect(pitB.flat.expenseDeduction).toBeCloseTo(86778, 2);
    expect(pitB.pnd94.applicable).toBe(true);
    expect(pitB.pnd94.h1HalfAllowance).toBe(30000);
  });

  it('tracks Outbound 50 Tawi WHT Payable (PND 3 / PND 53), exports CSV, and preserves WHT receivable', () => {
    expect(
      generateNextWhtCertNo('2027-01-25', ['50TW-202701-001', '50TW-202701-002']),
    ).toBe('50TW-202701-003');

    const caseA = createCaseASeed();
    const freelancePnd3: LedgerEntry = {
      entry_id: 'LED-EXP-WHT-01',
      date: '2027-01-25',
      type: 'EXPENSE',
      category: 'ค่าจ้างฟรีแลนซ์เสริม',
      doc_ref: '50TW-202701-001',
      customer_id: '',
      description: 'จ้างออกแบบ UI/UX โครงการลูกค้า',
      amount: 10000,
      wht_amount: 300,
      wht_rate: 0.03,
      wht_form_type: 'PND3',
      wht_income_type: 'ค่าจ้างทำของ / ค่าบริการ (ม.40(7)/(8))',
      wht_cert_no: '50TW-202701-001',
      vendor_name: 'นายสมชาย ดีไซเนอร์',
      vendor_tax_id: '1409900112233',
      vendor_address: '99 ถ.มิตรภาพ จ.ขอนแก่น 40000',
      status: 'Paid',
      note: 'หัก 3% ออก 50 ทวิแล้ว',
    };

    const agencyPnd53: LedgerEntry = {
      entry_id: 'LED-EXP-WHT-02',
      date: '2027-01-28',
      type: 'EXPENSE',
      category: 'ค่าจ้างฟรีแลนซ์เสริม',
      doc_ref: 'TIV-2027-088',
      customer_id: '',
      description: 'จ้างบริษัทพัฒนา API',
      amount: 20000,
      vat_amount: 1400,
      wht_amount: 600,
      wht_rate: 0.03,
      wht_form_type: 'PND53',
      wht_income_type: 'ค่าจ้างทำของ / ค่าบริการ (ม.40(7)/(8))',
      wht_cert_no: '50TW-202701-002',
      vendor_name: 'บริษัท เทคสตูดิโอ จำกัด',
      vendor_tax_id: '0105561234567',
      vendor_address: '101 อาคารดิจิทัล กรุงเทพฯ',
      tax_invoice_no: 'TIV-2027-088',
      status: 'Paid',
      note: 'VAT 7% + หัก 3% ภ.ง.ด.53',
    };

    const withOutboundWht = {
      ...caseA,
      ledger: [...caseA.ledger, freelancePnd3, agencyPnd53],
    };

    const payable = buildWhtPayableSummary(withOutboundWht, '2027-01');
    expect(payable.pnd3Count).toBe(1);
    expect(payable.pnd3TaxBase).toBe(10000);
    expect(payable.pnd3WhtTotal).toBe(300);
    expect(payable.pnd53Count).toBe(1);
    expect(payable.pnd53TaxBase).toBe(20000);
    expect(payable.pnd53WhtTotal).toBe(600);
    expect(payable.totalTaxBase).toBe(30000);
    expect(payable.totalWhtPayable).toBe(900);
    expect(payable.totalNetPaid).toBe(30500);

    const csvAll = exportWhtPayableCsv(payable, 'ALL');
    const csvPnd3 = exportWhtPayableCsv(payable, 'PND3');
    const csvPnd53 = exportWhtPayableCsv(payable, 'PND53');
    expect(csvAll.startsWith(UTF8_BOM)).toBe(true);
    expect(csvPnd3.includes('50TW-202701-001')).toBe(true);
    expect(csvPnd3.includes('50TW-202701-002')).toBe(false);
    expect(csvPnd53.includes('50TW-202701-002')).toBe(true);
    expect(csvPnd53.includes('50TW-202701-001')).toBe(false);

    // Ensure Case A WHT receivable & PIT WHT credit stay strictly unchanged (3,060 THB)
    const metrics = calculateDashboardMetrics(
      withOutboundWht.documents,
      withOutboundWht.ledger,
      'service',
      '2027-01-31',
    );
    expect(metrics.whtTotalRecognized).toBe(3060);
    const pit = estimateThaiPersonalIncomeTax(withOutboundWht, '2027', {
      incomeSection: '40(2)',
    });
    expect(pit.whtCreditTotal).toBe(3060);
  });

  it('exports RD Prep pipe-delimited .txt files for PND 3 and PND 53 with Buddhist Era dates and Thai name splitting', () => {
    const caseA = createCaseASeed();
    const withVendorContacts = {
      ...caseA,
      settings: {
        ...caseA.settings,
        taxId: '1-4099-00999-88-7',
        branchCode: '00000',
      },
      customers: [
        ...caseA.customers,
        {
          customer_id: 'VEND-01',
          name: 'บริษัท เทคสตูดิโอ จำกัด',
          customer_type: 'B2B' as const,
          contact_role: 'vendor' as const,
          phone: '02-000-0000',
          email: '',
          province: 'กรุงเทพฯ',
          tax_id: '0105561234567',
          branch_code: '00002',
          address: '101 อาคารดิจิทัล|ชั้น 5\nกรุงเทพฯ',
          notes: '',
        },
      ],
      ledger: [
        ...caseA.ledger,
        {
          entry_id: 'LED-EXP-RD-01',
          date: '2027-01-25',
          type: 'EXPENSE' as const,
          category: 'ค่าจ้างฟรีแลนซ์เสริม',
          doc_ref: '50TW-202701-001',
          customer_id: '',
          description: 'จ้างออกแบบ UI',
          amount: 10000,
          wht_amount: 300,
          wht_rate: 0.03,
          wht_form_type: 'PND3' as const,
          wht_income_type: 'ค่าจ้างทำของ / ค่าบริการ (ม.40(7)/(8))',
          wht_cert_no: '50TW-202701-001',
          vendor_name: 'นายสมชาย ดีไซเนอร์',
          vendor_tax_id: '1-4099-00112-23-3',
          vendor_address: '99 ถ.มิตรภาพ|จ.ขอนแก่น 40000',
          status: 'Paid' as const,
          note: '',
        },
        {
          entry_id: 'LED-EXP-RD-02',
          date: '2027-01-28',
          type: 'EXPENSE' as const,
          category: 'ค่าจ้างฟรีแลนซ์เสริม',
          doc_ref: 'TIV-01',
          customer_id: '',
          description: 'จ้างพัฒนา API',
          amount: 20000,
          wht_amount: 600,
          wht_rate: 0.03,
          wht_form_type: 'PND53' as const,
          wht_income_type: 'ค่าจ้างทำของ / ค่าบริการ (ม.40(7)/(8))',
          wht_cert_no: '50TW-202701-002',
          vendor_name: 'บริษัท เทคสตูดิโอ จำกัด',
          vendor_tax_id: '0105561234567',
          vendor_address: '101 อาคารดิจิทัล|ชั้น 5\nกรุงเทพฯ',
          status: 'Paid' as const,
          note: '',
        },
      ],
    };

    const payable = buildWhtPayableSummary(withVendorContacts, '2027-01');

    expect(
      buildRdPrepFilename('PND3', withVendorContacts.settings, '2027-01'),
    ).toBe('PND3_1409900999887_000000_2570_01_00_00.txt');
    expect(
      buildRdPrepFilename('PND53', withVendorContacts.settings, '2027'),
    ).toBe('PND53_1409900999887_000000_2570_ALL_00_00.txt');

    const pnd3Txt = exportRdPrepWhtTxt(payable, 'PND3');
    expect(pnd3Txt.startsWith(UTF8_BOM)).toBe(false);
    expect(pnd3Txt).toContain('\r\n');
    const pnd3Lines = pnd3Txt.split('\r\n');
    expect(pnd3Lines).toHaveLength(2);
    expect(pnd3Lines[0].split('|')).toHaveLength(12);
    const pnd3Cols = pnd3Lines[1].split('|');
    expect(pnd3Cols).toHaveLength(12);
    expect(pnd3Cols).toEqual([
      '1',
      '1409900112233',
      'นาย',
      'สมชาย',
      'ดีไซเนอร์',
      '99 ถ.มิตรภาพ จ.ขอนแก่น 40000',
      '25/01/2570',
      'ค่าจ้างทำของ / ค่าบริการ (ม.40(7)/(8))',
      '3.00',
      '10000.00',
      '300.00',
      '1',
    ]);

    const pnd53Txt = exportRdPrepWhtTxt(payable, 'PND53');
    const pnd53Lines = pnd53Txt.split('\r\n');
    expect(pnd53Lines).toHaveLength(2);
    expect(pnd53Lines[0].split('|')).toHaveLength(12);
    const pnd53Cols = pnd53Lines[1].split('|');
    expect(pnd53Cols).toHaveLength(12);
    expect(pnd53Cols).toEqual([
      '1',
      '0105561234567',
      '00002',
      'บริษัท',
      'เทคสตูดิโอ จำกัด',
      '101 อาคารดิจิทัล ชั้น 5 กรุงเทพฯ',
      '28/01/2570',
      'ค่าจ้างทำของ / ค่าบริการ (ม.40(7)/(8))',
      '3.00',
      '20000.00',
      '600.00',
      '1',
    ]);
  });
});
