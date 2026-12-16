import React, { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  FileText,
  Printer,
  Receipt,
  ShieldAlert,
} from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import { getTodayYmd } from '../domain/calculations';
import { formatThaiDate, formatThb } from '../domain/formatters';
import {
  buildETaxSummaryJson,
  buildPp30Report,
  buildRdPrepFilename,
  buildWht50TawiSummary,
  buildWhtPayableSummary,
  estimateThaiPersonalIncomeTax,
  exportPp30InputVatCsv,
  exportPp30OutputVatCsv,
  exportRdPrepWhtTxt,
  exportWht50TawiCsv,
  exportWhtPayableCsv,
} from '../domain/thaiTaxReports';
import { Wht50TawiPreviewModal } from '../components/tax/Print50TawiView';
import type { LedgerEntry, ThaiIncomeSection } from '../types/solonexos';

type TaxTab = 'pp30' | 'wht50' | 'pit';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const TaxCenterPage: React.FC = () => {
  const {
    dataset,
    availablePeriods,
    storageMode,
    can,
    updateWhtCertStatus,
    saveSettings,
    triggerPrintWht,
    setActivePage,
    mutating,
  } = useSoloNex();

  const defaultYmd =
    storageMode === 'demo' && dataset.settings.demoAsOfDate
      ? dataset.settings.demoAsOfDate
      : getTodayYmd();

  const monthOptions = useMemo(() => {
    const set = new Set([defaultYmd.slice(0, 7), ...availablePeriods.months]);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availablePeriods.months, defaultYmd]);

  const yearOptions = useMemo(() => {
    const set = new Set([defaultYmd.slice(0, 4), ...availablePeriods.years]);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availablePeriods.years, defaultYmd]);

  const [activeTab, setActiveTab] = useState<TaxTab>('pp30');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => availablePeriods.months[0] || defaultYmd.slice(0, 7),
  );
  const [selectedYear, setSelectedYear] = useState<string>(
    () => availablePeriods.years[0] || defaultYmd.slice(0, 4),
  );
  const [certDrafts, setCertDrafts] = useState<Record<string, string>>({});
  const [whtSubTab, setWhtSubTab] = useState<'receivable' | 'payable'>(
    'receivable',
  );
  const [whtPayablePeriodMode, setWhtPayablePeriodMode] = useState<
    'month' | 'year'
  >('month');
  const [previewWhtEntry, setPreviewWhtEntry] = useState<LedgerEntry | null>(
    null,
  );
  const [incomeSection, setIncomeSection] = useState<ThaiIncomeSection>(() =>
    dataset.settings.businessMode === 'retail' ? '40(8)' : '40(2)',
  );
  const [personalAllowance, setPersonalAllowance] = useState<number>(60000);
  const [extraAllowances, setExtraAllowances] = useState<number>(0);

  const canExportTax = can('tax:export');
  const canUpdateWhtCert = can('documents:credit_note');

  const effectiveMonth = monthOptions.includes(selectedMonth)
    ? selectedMonth
    : monthOptions[0];
  const effectiveYear = yearOptions.includes(selectedYear)
    ? selectedYear
    : yearOptions[0];

  const pp30 = useMemo(
    () => buildPp30Report(dataset, effectiveMonth),
    [dataset, effectiveMonth],
  );

  const whtSummary = useMemo(
    () => buildWht50TawiSummary(dataset, effectiveYear),
    [dataset, effectiveYear],
  );

  const whtPayablePeriod =
    whtPayablePeriodMode === 'month' ? effectiveMonth : effectiveYear;

  const whtPayableSummary = useMemo(
    () => buildWhtPayableSummary(dataset, whtPayablePeriod),
    [dataset, whtPayablePeriod],
  );

  const whtPayableYearCount = useMemo(
    () => buildWhtPayableSummary(dataset, effectiveYear).rows.length,
    [dataset, effectiveYear],
  );

  const pitEstimate = useMemo(
    () =>
      estimateThaiPersonalIncomeTax(dataset, effectiveYear, {
        incomeSection,
        personalAllowance,
        extraAllowances,
      }),
    [dataset, effectiveYear, extraAllowances, incomeSection, personalAllowance],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-slate-900">
            ศูนย์ภาษีไทย &amp; e-Tax Bridge (ภ.พ.30 · 50 ทวิ · ภ.ง.ด.90/94)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            สรุปภาษีขาย–ภาษีซื้อรายเดือน ติดตามหนังสือรับรอง 50 ทวิ และเปรียบเทียบการคำนวณภาษีเงินได้บุคคลธรรมดา (หักเหมา vs หักตามจริง)
          </p>
        </div>
        {!dataset.settings.vatRegistered && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            กิจการอยู่นอกระบบ VAT (เปิดโหมด VAT 7% ได้ที่หน้าตั้งค่า)
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm text-xs">
        {[
          {
            id: 'pp30' as const,
            label: 'ภ.พ.30 (VAT 7% รายเดือน) & e-Tax JSON',
            icon: Receipt,
          },
          {
            id: 'wht50' as const,
            label: `50 ทวิ & ภ.ง.ด.3/53 (${whtSummary.pendingCount} รอรับ · ${whtPayableYearCount} ออกแล้ว)`,
            icon: FileCode2,
          },
          {
            id: 'pit' as const,
            label: 'ประมาณการ ภ.ง.ด.94 / ภ.ง.ด.90',
            icon: Calculator,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold transition ${
                active
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PP.30 & e-Tax JSON */}
      {activeTab === 'pp30' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">เลือกเดือนภาษี (ภ.พ.30):</span>
              <select
                value={effectiveMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold bg-white"
              >
                {monthOptions.map((ym) => (
                  <option key={ym} value={ym}>
                    {ym}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!canExportTax}
                onClick={() =>
                  triggerDownload(
                    `pp30_output_vat_${effectiveMonth}.csv`,
                    exportPp30OutputVatCsv(pp30),
                    'text/csv;charset=utf-8;',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> Export ภาษีขาย CSV
              </button>
              <button
                type="button"
                disabled={!canExportTax}
                onClick={() =>
                  triggerDownload(
                    `pp30_input_vat_${effectiveMonth}.csv`,
                    exportPp30InputVatCsv(pp30),
                    'text/csv;charset=utf-8;',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> Export ภาษีซื้อ CSV
              </button>
              <button
                type="button"
                disabled={!canExportTax}
                onClick={() =>
                  triggerDownload(
                    `etax_summary_${effectiveMonth}.json`,
                    buildETaxSummaryJson(dataset, effectiveMonth),
                    'application/json;charset=utf-8;',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-emerald text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                <FileCode2 className="w-3.5 h-3.5" /> Export e-Tax JSON Bridge
              </button>
            </div>
          </div>

          {/* PP.30 KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="text-xs text-slate-500">ภาษีขาย (Output VAT 7%)</div>
              <div className="font-heading text-xl font-bold text-brand-navy mt-1">
                ฿{formatThb(pp30.outputVat)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                ฐานยอดขายรวม: ฿{formatThb(pp30.totalSalesBase)} ({pp30.salesRows.length} เอกสาร)
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="text-xs text-slate-500">ภาษีซื้อ (Input VAT 7%)</div>
              <div className="font-heading text-xl font-bold text-sky-700 mt-1">
                ฿{formatThb(pp30.inputVat)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                ฐานค่าใช้จ่ายมีบิลภาษี: ฿{formatThb(pp30.totalPurchaseBase)} ({pp30.purchaseRows.length} รายการ)
              </div>
            </div>
            <div
              className={`rounded-xl border p-4 shadow-sm ${
                pp30.isCreditCarryForward
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div className="text-xs font-semibold text-slate-700">
                {pp30.isCreditCarryForward
                  ? 'ภาษีซื้อเกิน / เครดิตภาษี ภ.พ.30 ยกไปเดือนถัดไป'
                  : 'ภาษีมูลค่าเพิ่มที่ต้องนำส่งสุทธิ (ภ.พ.30)'}
              </div>
              <div
                className={`font-heading text-xl font-bold mt-1 ${
                  pp30.isCreditCarryForward ? 'text-emerald-800' : 'text-amber-900'
                }`}
              >
                ฿{formatThb(Math.abs(pp30.netVatPayable))}
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                (Output VAT ฿{formatThb(pp30.outputVat)} - Input VAT ฿{formatThb(pp30.inputVat)})
              </div>
            </div>
          </div>

          {/* Sales VAT Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 font-heading font-bold text-sm text-brand-navy">
              รายงานภาษีขาย (Sales Tax Report — {effectiveMonth})
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="p-3 text-left">วันที่</th>
                  <th className="p-3 text-left">เลขที่เอกสาร</th>
                  <th className="p-3 text-left">ชื่อผู้ซื้อ / ลูกค้า</th>
                  <th className="p-3 text-left">เลขผู้เสียภาษี / สาขา</th>
                  <th className="p-3 text-right">มูลค่าก่อน VAT</th>
                  <th className="p-3 text-right">ภาษีขาย 7%</th>
                  <th className="p-3 text-right">รวมมูลค่า</th>
                </tr>
              </thead>
              <tbody>
                {pp30.salesRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400">
                      ยังไม่มีเอกสารที่มี VAT 7% ในเดือน {effectiveMonth}
                    </td>
                  </tr>
                ) : (
                  pp30.salesRows.map((row) => (
                    <tr key={row.doc_id} className="border-b border-slate-100">
                      <td className="p-3 whitespace-nowrap">{formatThaiDate(row.date)}</td>
                      <td className="p-3 font-mono font-bold text-slate-800">
                        {row.doc_id}{' '}
                        {row.doc_type === 'CN' && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px]">
                            CN
                          </span>
                        )}
                      </td>
                      <td className="p-3">{row.customer_name}</td>
                      <td className="p-3 font-mono text-slate-500">
                        {row.customer_tax_id || '-'} ({row.customer_branch})
                      </td>
                      <td className="p-3 text-right">฿{formatThb(row.tax_base)}</td>
                      <td className="p-3 text-right font-semibold text-brand-navy">
                        ฿{formatThb(row.vat_amount)}
                      </td>
                      <td className="p-3 text-right font-bold">
                        ฿{formatThb(row.grand_total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Purchase VAT Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 font-heading font-bold text-sm text-sky-900">
              รายงานภาษีซื้อ (Purchase Input VAT — {effectiveMonth})
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="p-3 text-left">วันที่</th>
                  <th className="p-3 text-left">เลขที่ใบกำกับฯ</th>
                  <th className="p-3 text-left">ผู้ขาย / รายการ</th>
                  <th className="p-3 text-left">Tax ID ผู้ขาย</th>
                  <th className="p-3 text-right">ฐานภาษี</th>
                  <th className="p-3 text-right">ภาษีซื้อ 7%</th>
                </tr>
              </thead>
              <tbody>
                {pp30.purchaseRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      ยังไม่มีรายจ่ายที่ระบุ Input VAT 7% ในเดือน {effectiveMonth} (บันทึกได้ที่หน้าสมุดบัญชีรายรับ-รายจ่าย)
                    </td>
                  </tr>
                ) : (
                  pp30.purchaseRows.map((row) => (
                    <tr key={row.entry_id} className="border-b border-slate-100">
                      <td className="p-3 whitespace-nowrap">{formatThaiDate(row.date)}</td>
                      <td className="p-3 font-mono text-slate-800">{row.tax_invoice_no}</td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-800">{row.vendor_name}</div>
                        <div className="text-[11px] text-slate-500">{row.description}</div>
                      </td>
                      <td className="p-3 font-mono text-slate-500">{row.vendor_tax_id || '-'}</td>
                      <td className="p-3 text-right">฿{formatThb(row.tax_base)}</td>
                      <td className="p-3 text-right font-bold text-sky-700">
                        ฿{formatThb(row.vat_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: 50 ทวิ WHT Tracker (Receivable & Outbound Payable) */}
      {activeTab === 'wht50' && (
        <div className="space-y-4">
          {/* Sub-tab Switcher: ขาถูกหัก (รับใบ 50 ทวิ) vs ขาจ่าย (ออกใบ 50 ทวิ & ภ.ง.ด.3/53) */}
          <div className="bg-white rounded-xl border border-slate-200 p-2 shadow-sm flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setWhtSubTab('receivable')}
              className={`px-3.5 py-2 rounded-lg font-semibold transition ${
                whtSubTab === 'receivable'
                  ? 'bg-brand-navy text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              ขาถูกหัก (ลูกค้าหักเรา — รับใบ 50 ทวิ)
            </button>
            <button
              type="button"
              onClick={() => setWhtSubTab('payable')}
              className={`px-3.5 py-2 rounded-lg font-semibold transition ${
                whtSubTab === 'payable'
                  ? 'bg-amber-700 text-white'
                  : 'text-slate-600 hover:bg-amber-50'
              }`}
            >
              ขาจ่าย (เราหัก Outsource — ออกใบ 50 ทวิ &amp; ภ.ง.ด.3/53 · {whtPayableYearCount})
            </button>
          </div>

          {whtSubTab === 'receivable' ? (
            <>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700">ปีภาษี (ค.ศ.):</span>
                  <select
                    value={effectiveYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold bg-white"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!canExportTax}
                  onClick={() =>
                    triggerDownload(
                      `wht_50tawi_${effectiveYear}.csv`,
                      exportWht50TawiCsv(whtSummary),
                      'text/csv;charset=utf-8;',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" /> Export ทะเบียน 50 ทวิ CSV
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="text-xs text-slate-500">ยอด WHT ถูกหักรวมทั้งปี</div>
                  <div className="font-heading text-xl font-bold text-brand-navy mt-1">
                    ฿{formatThb(whtSummary.totalWhtAmount)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    ฐานรายได้ถูกหัก ณ ที่จ่าย: ฿{formatThb(whtSummary.totalTaxBase)}
                  </div>
                </div>
                <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-4 shadow-sm">
                  <div className="text-xs text-emerald-800 font-semibold">
                    ได้รับใบ 50 ทวิแล้ว ({whtSummary.collectedCount} บิล)
                  </div>
                  <div className="font-heading text-xl font-bold text-emerald-900 mt-1">
                    ฿{formatThb(whtSummary.collectedWhtAmount)}
                  </div>
                </div>
                <div className="bg-amber-50 rounded-xl border border-amber-200 p-4 shadow-sm">
                  <div className="text-xs text-amber-800 font-semibold">
                    รอติดตามใบ 50 ทวิ ({whtSummary.pendingCount} บิล)
                  </div>
                  <div className="font-heading text-xl font-bold text-amber-900 mt-1">
                    ฿{formatThb(whtSummary.pendingWhtAmount)}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="p-3 text-left">วันที่ / เอกสาร</th>
                      <th className="p-3 text-left">ผู้หัก (ลูกค้า B2B)</th>
                      <th className="p-3 text-right">ฐานก่อน VAT</th>
                      <th className="p-3 text-right">ภาษี 50 ทวิ</th>
                      <th className="p-3 text-left">เลขที่ใบ 50 ทวิ (ถ้ามี)</th>
                      <th className="p-3 text-center">สถานะเอกสาร</th>
                    </tr>
                  </thead>
                  <tbody>
                    {whtSummary.rows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-400">
                          ไม่มีรายการถูกหักภาษี ณ ที่จ่ายในปี {effectiveYear}
                        </td>
                      </tr>
                    ) : (
                      whtSummary.rows.map((r) => (
                        <tr key={r.doc_id} className="border-b border-slate-100">
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-800">
                              {r.doc_id}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatThaiDate(r.date)}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-slate-800">
                              {r.customer_name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              Tax ID: {r.customer_tax_id || '-'}
                            </div>
                          </td>
                          <td className="p-3 text-right">฿{formatThb(r.tax_base)}</td>
                          <td className="p-3 text-right font-bold text-amber-800">
                            ฿{formatThb(r.wht_amount)}{' '}
                            <span className="text-[10px] font-normal text-slate-500">
                              ({Number((r.wht_rate * 100).toFixed(2))}%)
                            </span>
                          </td>
                          <td className="p-3">
                            {r.doc_type === 'INV' ? (
                              <input
                                type="text"
                                placeholder="เช่น WHT-69-001"
                                value={certDrafts[r.doc_id] ?? r.wht_cert_no}
                                onChange={(e) =>
                                  setCertDrafts((prev) => ({
                                    ...prev,
                                    [r.doc_id]: e.target.value,
                                  }))
                                }
                                className="w-36 rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
                              />
                            ) : (
                              <span className="text-[11px] text-slate-400">CN ลดยอด</span>
                            )}
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            {r.doc_type === 'INV' ? (
                              <button
                                type="button"
                                disabled={mutating || !canUpdateWhtCert}
                                onClick={() =>
                                  void updateWhtCertStatus(
                                    r.doc_id,
                                    !r.wht_cert_received,
                                    certDrafts[r.doc_id] ?? r.wht_cert_no,
                                  )
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold text-[11px] transition disabled:opacity-50 ${
                                  r.wht_cert_received
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                }`}
                              >
                                {r.wht_cert_received ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" /> ได้รับแล้ว
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3.5 h-3.5" /> รอเอกสาร (คลิกยืนยัน)
                                  </>
                                )}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {!dataset.settings.enableOutboundWht && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2 text-amber-900">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>โหมดออกใบ 50 ทวิ ขาจ่ายยังไม่ได้เปิดใช้งาน:</strong> หากกิจการมีการจ้าง Outsource (ฟรีแลนซ์ / บริษัท) และเข้าระบบภาษีหัก ณ ที่จ่าย สามารถเปิดใช้งานเพื่อออกใบ 50 ทวิ A4 และสรุปนำส่ง ภ.ง.ด.3 / ภ.ง.ด.53 ได้ทันที
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void saveSettings({
                        ...dataset.settings,
                        enableOutboundWht: true,
                      })
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-amber-700 text-white font-semibold hover:bg-amber-800 disabled:opacity-50 shrink-0"
                  >
                    เปิดใช้งานโหมดออก 50 ทวิ ขาจ่าย
                  </button>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setWhtPayablePeriodMode('month')}
                      className={`px-3 py-1.5 font-semibold ${
                        whtPayablePeriodMode === 'month'
                          ? 'bg-brand-navy text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      รายเดือน (ยื่น ภ.ง.ด.3/53)
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhtPayablePeriodMode('year')}
                      className={`px-3 py-1.5 font-semibold ${
                        whtPayablePeriodMode === 'year'
                          ? 'bg-brand-navy text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      ทั้งปี
                    </button>
                  </div>
                  {whtPayablePeriodMode === 'month' ? (
                    <select
                      value={effectiveMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold bg-white"
                    >
                      {monthOptions.map((ym) => (
                        <option key={ym} value={ym}>
                          {ym}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={effectiveYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold bg-white"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canExportTax}
                    onClick={() =>
                      triggerDownload(
                        `pnd3_wht_payable_${whtPayablePeriod}.csv`,
                        exportWhtPayableCsv(whtPayableSummary, 'PND3'),
                        'text/csv;charset=utf-8;',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" /> Export ภ.ง.ด.3 CSV
                  </button>
                  <button
                    type="button"
                    disabled={!canExportTax}
                    onClick={() =>
                      triggerDownload(
                        `pnd53_wht_payable_${whtPayablePeriod}.csv`,
                        exportWhtPayableCsv(whtPayableSummary, 'PND53'),
                        'text/csv;charset=utf-8;',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" /> Export ภ.ง.ด.53 CSV
                  </button>
                  <button
                    type="button"
                    disabled={!canExportTax}
                    onClick={() =>
                      triggerDownload(
                        `wht_payable_all_${whtPayablePeriod}.csv`,
                        exportWhtPayableCsv(whtPayableSummary, 'ALL'),
                        'text/csv;charset=utf-8;',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" /> Export รวม CSV
                  </button>
                  <button
                    type="button"
                    disabled={!canExportTax || whtPayableSummary.pnd3Count === 0}
                    onClick={() =>
                      triggerDownload(
                        buildRdPrepFilename(
                          'PND3',
                          dataset.settings,
                          whtPayablePeriod,
                        ),
                        exportRdPrepWhtTxt(whtPayableSummary, 'PND3'),
                        'text/plain;charset=utf-8;',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
                    title="ส่งออก Text File (.txt) คั่นด้วย | สำหรับนำเข้าโปรแกรม RD Prep ภ.ง.ด.3"
                  >
                    <FileText className="w-3.5 h-3.5" /> Export RD Prep ภ.ง.ด.3 (.txt)
                  </button>
                  <button
                    type="button"
                    disabled={!canExportTax || whtPayableSummary.pnd53Count === 0}
                    onClick={() =>
                      triggerDownload(
                        buildRdPrepFilename(
                          'PND53',
                          dataset.settings,
                          whtPayablePeriod,
                        ),
                        exportRdPrepWhtTxt(whtPayableSummary, 'PND53'),
                        'text/plain;charset=utf-8;',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-700 text-white font-semibold hover:bg-amber-800 disabled:opacity-50"
                    title="ส่งออก Text File (.txt) คั่นด้วย | สำหรับนำเข้าโปรแกรม RD Prep ภ.ง.ด.53"
                  >
                    <FileText className="w-3.5 h-3.5" /> Export RD Prep ภ.ง.ด.53 (.txt)
                  </button>
                </div>
                <div className="w-full text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                  วิธีนำเข้า RD Prep: เลือกตัวคั่น <code className="font-mono font-bold">|</code> (Pipe), รหัสอักขระ UTF-8, ติ๊กบรรทัดแรกเป็นชื่อคอลัมน์, วันที่เป็น พ.ศ. <code className="font-mono">DD/MM/YYYY</code> พร้อมนำเข้าสร้างไฟล์ <code className="font-mono">.rdx</code>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="text-xs text-slate-500">
                    ภ.ง.ด.3 (บุคคลธรรมดา / ฟรีแลนซ์)
                  </div>
                  <div className="font-heading text-xl font-bold text-brand-navy mt-1">
                    ฿{formatThb(whtPayableSummary.pnd3WhtTotal)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {whtPayableSummary.pnd3Count} รายการ · ฐานจ่าย ฿
                    {formatThb(whtPayableSummary.pnd3TaxBase)}
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="text-xs text-slate-500">
                    ภ.ง.ด.53 (นิติบุคคล / บจก. / หจก.)
                  </div>
                  <div className="font-heading text-xl font-bold text-sky-800 mt-1">
                    ฿{formatThb(whtPayableSummary.pnd53WhtTotal)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {whtPayableSummary.pnd53Count} รายการ · ฐานจ่าย ฿
                    {formatThb(whtPayableSummary.pnd53TaxBase)}
                  </div>
                </div>
                <div className="bg-amber-50 rounded-xl border border-amber-200 p-4 shadow-sm">
                  <div className="text-xs font-semibold text-amber-900">
                    รวมภาษีหัก ณ ที่จ่ายต้องนำส่ง ({whtPayablePeriod})
                  </div>
                  <div className="font-heading text-xl font-bold text-amber-900 mt-1">
                    ฿{formatThb(whtPayableSummary.totalWhtPayable)}
                  </div>
                  <div className="text-[11px] text-amber-800 mt-1">
                    ยอดโอนสุทธิให้ผู้รับจ้างรวม: ฿
                    {formatThb(whtPayableSummary.totalNetPaid)}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="p-3 text-left">วันที่ / เลขที่ 50 ทวิ</th>
                      <th className="p-3 text-center">แบบยื่น</th>
                      <th className="p-3 text-left">ผู้รับเงิน (Outsource)</th>
                      <th className="p-3 text-left">ประเภทเงินได้ / รายการ</th>
                      <th className="p-3 text-right">จำนวนเงินที่จ่าย</th>
                      <th className="p-3 text-right">ภาษีที่หัก</th>
                      <th className="p-3 text-right">โอนสุทธิ</th>
                      <th className="p-3 text-center">พิมพ์ 50 ทวิ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {whtPayableSummary.rows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-slate-400 space-y-2">
                          <div>
                            ยังไม่มีรายการหัก ณ ที่จ่ายขาจ่ายในช่วง {whtPayablePeriod}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActivePage('ledger')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-navy text-white text-xs font-semibold hover:bg-brand-navy-dark"
                          >
                            ไปหน้าสมุดบัญชีเพื่อบันทึกรายจ่าย Outsource
                          </button>
                        </td>
                      </tr>
                    ) : (
                      whtPayableSummary.rows.map((r) => {
                        const matchedEntry = dataset.ledger.find(
                          (e) => e.entry_id === r.entry_id,
                        );
                        return (
                          <tr
                            key={r.entry_id}
                            className="border-b border-slate-100 hover:bg-slate-50/70"
                          >
                            <td className="p-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-slate-800">
                                {r.wht_cert_no}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatThaiDate(r.date)}
                              </div>
                            </td>
                            <td className="p-3 text-center whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                  r.wht_form_type === 'PND53'
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {r.wht_form_type === 'PND53'
                                  ? 'ภ.ง.ด.53'
                                  : 'ภ.ง.ด.3'}
                              </span>
                            </td>
                            <td className="p-3">
                              <div className="font-semibold text-slate-800">
                                {r.vendor_name}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400">
                                Tax ID: {r.vendor_tax_id || '-'}
                              </div>
                            </td>
                            <td className="p-3 max-w-xs">
                              <div className="font-medium text-slate-800">
                                {r.description}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {r.wht_income_type}
                              </div>
                            </td>
                            <td className="p-3 text-right whitespace-nowrap">
                              ฿{formatThb(r.gross_amount)}
                            </td>
                            <td className="p-3 text-right font-bold text-amber-800 whitespace-nowrap">
                              ฿{formatThb(r.wht_amount)}{' '}
                              <span className="text-[10px] font-normal text-slate-500">
                                ({Number((r.wht_rate * 100).toFixed(2))}%)
                              </span>
                            </td>
                            <td className="p-3 text-right font-semibold text-emerald-800 whitespace-nowrap">
                              ฿{formatThb(r.net_paid)}
                            </td>
                            <td className="p-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                disabled={!matchedEntry}
                                onClick={() => {
                                  if (matchedEntry) {
                                    setPreviewWhtEntry(matchedEntry);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-semibold text-[11px] hover:bg-amber-200 disabled:opacity-50"
                              >
                                <Printer className="w-3.5 h-3.5" /> ดู / พิมพ์ 50 ทวิ
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                <strong>[HUMAN-VERIFY]</strong> ยื่นแบบ ภ.ง.ด.3 / ภ.ง.ด.53 ภายในวันที่ 7 ของเดือนถัดไป (หรือวันที่ 15 หากยื่นผ่านระบบ e-Filing ของกรมสรรพากร) พร้อมตรวจสอบเลขประจำตัวผู้เสียภาษีและอัตราหัก ณ ที่จ่ายกับนักบัญชีทุกครั้งก่อนยื่นจริง
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ภ.ง.ด.94 / ภ.ง.ด.90 PIT Estimator */}
      {activeTab === 'pit' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                ปีภาษี (ค.ศ.)
              </label>
              <select
                value={effectiveYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                ประเภทเงินได้พึงประเมิน
              </label>
              <select
                value={incomeSection}
                onChange={(e) =>
                  setIncomeSection(e.target.value as ThaiIncomeSection)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
              >
                <option value="40(2)">ม.40(2) รับจ้าง/ฟรีแลนซ์ (เหมา 50% สูงสุด 100k)</option>
                <option value="40(6)">ม.40(6) วิชาชีพอิสระ (เหมา 30%)</option>
                <option value="40(8)">ม.40(8) ขายของ/พาณิชย์/ออนไลน์ (เหมา 60%)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                ค่าลดหย่อนส่วนตัว (บาท)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={personalAllowance}
                onChange={(e) =>
                  setPersonalAllowance(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                ลดหย่อนเพิ่มเติม (ประกัน/RMF/อื่นๆ)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={extraAllowances}
                onChange={(e) =>
                  setExtraAllowances(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-emerald-900 text-sm">
                คำแนะนำเบื้องต้นสำหรับปี {effectiveYear} (ม.{incomeSection}):{' '}
                {pitEstimate.recommendedMethod === 'equal'
                  ? 'ภาษีสุทธิเท่ากันทั้ง 2 วิธี'
                  : pitEstimate.recommendedMethod === 'actual'
                    ? 'เลือก "หักค่าใช้จ่ายตามจริง" ประหยัดกว่า'
                    : 'เลือก "หักค่าใช้จ่ายแบบเหมา" ประหยัดกว่า'}
              </div>
              <div className="text-emerald-800 mt-0.5">
                รายได้รวมทั้งปี (ก่อน VAT): ฿{formatThb(pitEstimate.annualGrossIncome)}{' '}
                · เครดิตภาษี 50 ทวิสะสม: ฿{formatThb(pitEstimate.whtCreditTotal)}
              </div>
            </div>
            {pitEstimate.taxSavings > 0 && (
              <span className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold">
                ประหยัดภาษี ฿{formatThb(pitEstimate.taxSavings)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[pitEstimate.flat, pitEstimate.actual].map((calc) => {
              const isRec = pitEstimate.recommendedMethod === calc.method;
              return (
                <div
                  key={calc.method}
                  className={`bg-white rounded-xl border p-5 shadow-sm space-y-2 text-xs ${
                    isRec ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading font-bold text-sm text-brand-navy">
                      {calc.label}
                    </h3>
                    {isRec && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        แนะนำ
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="flex justify-between">
                      <span className="text-slate-600">เงินได้พึงประเมินทั้งปี:</span>
                      <span className="font-semibold">฿{formatThb(pitEstimate.annualGrossIncome)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">หักค่าใช้จ่าย:</span>
                      <span className="text-rose-600 font-semibold">-฿{formatThb(calc.expenseDeduction)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">หักค่าลดหย่อนรวม:</span>
                      <span className="text-rose-600 font-semibold">-฿{formatThb(calc.totalAllowances)}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-100 font-semibold text-slate-900">
                      <span>เงินได้สุทธิเพื่อคำนวณภาษี:</span>
                      <span>฿{formatThb(calc.netTaxableIncome)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">ภาษีคำนวณตามขั้นบันได (0–35%):</span>
                      <span className="font-semibold">฿{formatThb(calc.grossTax)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">หักเครดิตภาษี 50 ทวิสะสม:</span>
                      <span className="text-emerald-700 font-semibold">-฿{formatThb(pitEstimate.whtCreditTotal)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t-2 border-brand-navy text-sm font-bold text-brand-navy">
                      <span>
                        {calc.netTaxPayable < 0 ? 'ยอดขอคืนภาษีโดยประมาณ:' : 'ภาษี ภ.ง.ด.90 ที่ต้องชำระเพิ่ม:'}
                      </span>
                      <span>฿{formatThb(Math.abs(calc.netTaxPayable))}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm text-xs space-y-2">
            <div className="font-heading font-bold text-sm text-brand-navy">
              ประมาณการ ภ.ง.ด.94 (ครึ่งปีแรก ม.ค.–มิ.ย. {effectiveYear})
            </div>
            {!pitEstimate.pnd94.applicable ? (
              <p className="text-slate-600">
                เงินได้ประเภท <strong>ม.40(2)</strong> โดยทั่วไปไม่ต้องยื่นภาษีครึ่งปี (ภ.ง.ด.94) — ยื่นเฉพาะ ภ.ง.ด.90 ประจำปี (หากมีเงินได้ ม.40(5)–40(8) กรุณาเลือกให้ตรงประเภทด้านบน)
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <span className="text-slate-500 block">รายได้ครึ่งปีแรก (ม.ค.–มิ.ย.):</span>
                  <strong className="text-sm text-slate-900">฿{formatThb(pitEstimate.pnd94.h1GrossIncome)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">ลดหย่อนครึ่งปีแรก (50%):</span>
                  <strong className="text-sm text-slate-900">฿{formatThb(pitEstimate.pnd94.h1HalfAllowance)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">ประมาณการ ภ.ง.ด.94 (หักเหมา):</span>
                  <strong className="text-sm text-brand-navy">฿{formatThb(Math.max(0, pitEstimate.pnd94.estimatedHalfYearTaxFlat))}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">ประมาณการ ภ.ง.ด.94 (หักตามจริง):</span>
                  <strong className="text-sm text-brand-emerald">฿{formatThb(Math.max(0, pitEstimate.pnd94.estimatedHalfYearTaxActual))}</strong>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <Wht50TawiPreviewModal
        open={previewWhtEntry !== null}
        entry={previewWhtEntry}
        settings={dataset.settings}
        onPrint={(entry) => triggerPrintWht(entry)}
        onClose={() => setPreviewWhtEntry(null)}
      />
    </div>
  );
};
