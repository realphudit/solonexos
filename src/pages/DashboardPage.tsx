import React from 'react';
import { ArrowRight, Calendar, FileText, Sparkles } from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import { getQuarterFromYmd } from '../domain/calculations';
import { formatThaiDate, formatThb } from '../domain/formatters';
import { AlertsPanel } from '../components/dashboard/AlertsPanel';
import { KpiCards } from '../components/dashboard/KpiCards';
import { RevenueExpenseChart } from '../components/dashboard/RevenueExpenseChart';
import { TopRankingsPanel } from '../components/dashboard/TopRankingsPanel';
import { VatMeterCard } from '../components/dashboard/VatMeterCard';
import { StatusBadge } from '../components/common/StatusBadge';
import type { PeriodFilter } from '../types/solonexos';

function encodePeriodValue(filter: PeriodFilter): string {
  if (filter.type === 'all' || !filter.value) return 'all';
  return `${filter.type}:${filter.value}`;
}

function decodePeriodValue(encoded: string): PeriodFilter {
  if (encoded === 'all') return { type: 'all' };
  const [type, value] = encoded.split(':');
  if (type === 'year' && value) return { type: 'year', value };
  if (type === 'quarter' && value) return { type: 'quarter', value };
  if (type === 'month' && value) return { type: 'month', value };
  return { type: 'all' };
}

export const DashboardPage: React.FC = () => {
  const {
    dataset,
    metrics,
    alerts,
    periodFilter,
    setPeriodFilter,
    availablePeriods,
    setActivePage,
    triggerPrint,
  } = useSoloNex();

  const recentDocs = [...dataset.documents]
    .sort(
      (a, b) => b.date.localeCompare(a.date) || b.doc_id.localeCompare(a.doc_id),
    )
    .slice(0, 5);

  const presetMonth = metrics.asOfDate.slice(0, 7);
  const presetQuarter = getQuarterFromYmd(metrics.asOfDate);
  const presetYear = metrics.asOfDate.slice(0, 4);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-slate-900">
            แดชบอร์ดผู้ประกอบการรายเดี่ยว (Executive Dashboard)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            สรุปผลดำเนินงานตามเกณฑ์คงค้างและเงินสด · ข้อมูลอ้างอิง ณ วันที่{' '}
            {formatThaiDate(metrics.asOfDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 text-[11px] shadow-sm">
            {[
              {
                label: 'ทั้งหมด',
                active: periodFilter.type === 'all',
                next: { type: 'all' as const },
              },
              {
                label: 'เดือนนี้',
                active:
                  periodFilter.type === 'month' &&
                  periodFilter.value === presetMonth,
                next: { type: 'month' as const, value: presetMonth },
              },
              {
                label: 'ไตรมาสนี้',
                active:
                  periodFilter.type === 'quarter' &&
                  periodFilter.value === presetQuarter,
                next: { type: 'quarter' as const, value: presetQuarter },
              },
              {
                label: 'ปีนี้',
                active:
                  periodFilter.type === 'year' &&
                  periodFilter.value === presetYear,
                next: { type: 'year' as const, value: presetYear },
              },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPeriodFilter(p.next)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  p.active
                    ? 'bg-brand-navy text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs shadow-sm">
            <Calendar className="w-3.5 h-3.5 text-brand-navy" />
            <span className="font-semibold text-slate-600">ช่วงเวลา:</span>
            <select
              value={encodePeriodValue(periodFilter)}
              onChange={(e) => setPeriodFilter(decodePeriodValue(e.target.value))}
              className="bg-transparent font-semibold text-brand-navy focus:outline-none"
            >
              <option value="all">ทั้งหมด (All Time)</option>
              {availablePeriods.years.length > 0 && (
                <optgroup label="รายปี">
                  {availablePeriods.years.map((y) => (
                    <option key={`year-${y}`} value={`year:${y}`}>
                      ทั้งปี {y} (พ.ศ. {Number.parseInt(y, 10) + 543})
                    </option>
                  ))}
                </optgroup>
              )}
              {availablePeriods.quarters.length > 0 && (
                <optgroup label="รายไตรมาส">
                  {availablePeriods.quarters.map((q) => (
                    <option key={`quarter-${q}`} value={`quarter:${q}`}>
                      ไตรมาส {q}
                    </option>
                  ))}
                </optgroup>
              )}
              {availablePeriods.months.length > 0 && (
                <optgroup label="รายเดือน">
                  {availablePeriods.months.map((m) => (
                    <option key={`month-${m}`} value={`month:${m}`}>
                      เดือน {m}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setActivePage('documents')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-navy text-white text-xs font-semibold hover:bg-brand-navy-dark shadow-sm"
          >
            <Sparkles className="w-4 h-4 text-emerald-300" />
            สร้างใบเสนอราคา / ใบแจ้งหนี้ใหม่
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <KpiCards metrics={metrics} />

      <VatMeterCard
        metrics={metrics}
        vatRegistered={dataset.settings.vatRegistered}
      />

      <AlertsPanel alerts={alerts} mode={dataset.settings.businessMode} />

      <RevenueExpenseChart metrics={metrics} />

      <TopRankingsPanel
        topItems={metrics.topItems}
        topCustomers={metrics.topCustomers}
        businessMode={dataset.settings.businessMode}
      />

      {/* Recent Documents */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 font-heading text-sm font-bold text-slate-900">
            <FileText className="w-4 h-4 text-brand-navy" />
            เอกสารล่าสุด ({recentDocs.length} จากทั้งหมด {dataset.documents.length})
          </div>
          <button
            type="button"
            onClick={() => setActivePage('documents')}
            className="text-xs font-semibold text-brand-emerald hover:underline"
          >
            ดูเอกสารทั้งหมด →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left">เลขที่เอกสาร</th>
                <th className="py-2 text-left">วันที่</th>
                <th className="py-2 text-left">ลูกค้า / ช่องทาง</th>
                <th className="py-2 text-right">ยอดรวม</th>
                <th className="py-2 text-center">สถานะ</th>
                <th className="py-2 text-right">พิมพ์</th>
              </tr>
            </thead>
            <tbody>
              {recentDocs.map((doc) => (
                <tr key={doc.doc_id} className="border-b border-slate-100">
                  <td className="py-2 font-mono font-semibold text-brand-navy">
                    {doc.doc_id}
                  </td>
                  <td className="py-2 text-slate-600">{formatThaiDate(doc.date)}</td>
                  <td className="py-2 text-slate-800">{doc.customer_name}</td>
                  <td className="py-2 text-right font-semibold">
                    ฿{formatThb(doc.gross_amount)}
                  </td>
                  <td className="py-2 text-center">
                    <StatusBadge status={doc.status} />
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => triggerPrint(doc)}
                      className="text-brand-navy hover:underline font-semibold"
                    >
                      PDF A4
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
