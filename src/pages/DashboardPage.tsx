import React from 'react';
import { ArrowRight, FileText, Sparkles } from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import { formatThaiDate, formatThb } from '../domain/formatters';
import { AlertsPanel } from '../components/dashboard/AlertsPanel';
import { KpiCards } from '../components/dashboard/KpiCards';
import { RevenueExpenseChart } from '../components/dashboard/RevenueExpenseChart';
import { VatMeterCard } from '../components/dashboard/VatMeterCard';
import { StatusBadge } from '../components/common/StatusBadge';

export const DashboardPage: React.FC = () => {
  const { dataset, metrics, alerts, setActivePage, triggerPrint } = useSoloNex();
  const recentDocs = dataset.documents.slice(0, 5);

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

      <KpiCards metrics={metrics} />

      <VatMeterCard
        metrics={metrics}
        vatRegistered={dataset.settings.vatRegistered}
      />

      <AlertsPanel alerts={alerts} mode={dataset.settings.businessMode} />

      <RevenueExpenseChart metrics={metrics} />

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
