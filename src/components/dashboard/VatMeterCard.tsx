import React from 'react';
import { AlertTriangle, CheckCircle2, Flame } from 'lucide-react';
import { formatThb } from '../../domain/formatters';
import type { DashboardMetrics } from '../../types/solonexos';

export const VatMeterCard: React.FC<{
  metrics: DashboardMetrics;
  vatRegistered: boolean;
}> = ({ metrics, vatRegistered }) => {
  const cappedPct = Math.min(100, Math.max(0, metrics.vatProgressPct));

  const barColor = vatRegistered
    ? 'bg-sky-600'
    : metrics.vatAlertLevel === 'danger'
      ? 'bg-rose-600'
      : metrics.vatAlertLevel === 'warning'
        ? 'bg-amber-500'
        : 'bg-brand-emerald';

  const boxStyle = vatRegistered
    ? 'border-sky-200 bg-sky-50/40'
    : metrics.vatAlertLevel === 'danger'
      ? 'border-rose-300 bg-rose-50/70'
      : metrics.vatAlertLevel === 'warning'
        ? 'border-amber-300 bg-amber-50/70'
        : 'border-emerald-200 bg-white';

  return (
    <section className={`rounded-xl border p-4 shadow-sm ${boxStyle}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {vatRegistered ? (
            <CheckCircle2 className="w-5 h-5 text-sky-600 shrink-0" />
          ) : metrics.vatAlertLevel === 'danger' ? (
            <Flame className="w-5 h-5 text-rose-600 shrink-0" />
          ) : metrics.vatAlertLevel === 'warning' ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-brand-emerald shrink-0" />
          )}
          <div>
            <h2 className="font-heading text-sm font-bold text-slate-900">
              มาตรวัดเกณฑ์รายได้จดทะเบียน VAT 1,800,000 บาท/ปี (ประมาณการตามปีปฏิทิน)
            </h2>
            <p className="text-xs text-slate-600">
              ยอดขาย/รายได้คาดการณ์ทั้งปี:{' '}
              <strong className="text-slate-900">
                ฿{formatThb(metrics.annualProjectedRevenue, 0)}
              </strong>{' '}
              ({metrics.vatProgressPct.toFixed(2)}% ของ 1.8 ล้านบาท)
              {vatRegistered
                ? ' · จดทะเบียน VAT 7% แล้ว (หมายเหตุ: v1.0 ยังไม่คิด VAT 7% บนใบแจ้งหนี้ โปรดออกใบกำกับภาษีผ่านระบบบัญชี/e-Tax)'
                : metrics.vatRemaining > 0
                  ? ` · เหลือระยะห่างอีก ฿${formatThb(metrics.vatRemaining, 0)}`
                  : ' · เกินเกณฑ์ 1.8 ล้านบาทแล้ว — ต้องเตรียมจด VAT ภายใน 30 วัน'}
            </p>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
            vatRegistered
              ? 'bg-sky-100 text-sky-800'
              : metrics.vatAlertLevel === 'danger'
                ? 'bg-rose-100 text-rose-800'
                : metrics.vatAlertLevel === 'warning'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-800'
          }`}
        >
          {vatRegistered
            ? 'จดทะเบียน VAT 7% แล้ว'
            : metrics.vatAlertLevel === 'danger'
              ? 'เสี่ยงสูง: แตะ/เกินเกณฑ์ VAT 1.8M'
              : metrics.vatAlertLevel === 'warning'
                ? 'เฝ้าระวัง: ใกล้แตะเกณฑ์ 1.8M!'
                : 'ปลอดภัย (< 85% ของเกณฑ์)'}
        </span>
      </div>

      <div className="mt-3 w-full h-3 bg-slate-200 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${barColor}`}
          style={{ width: `${cappedPct}%` }}
        />
      </div>
    </section>
  );
};
