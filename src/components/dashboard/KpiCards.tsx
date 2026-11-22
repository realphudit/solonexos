import React from 'react';
import {
  Banknote,
  Clock,
  FileCheck2,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatThb } from '../../domain/formatters';
import type { DashboardMetrics } from '../../types/solonexos';

interface CardSpec {
  title: string;
  value: string;
  subtitle: string;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const KpiCards: React.FC<{ metrics: DashboardMetrics }> = ({
  metrics,
}) => {
  const isRetail = metrics.businessMode === 'retail';

  const cards: CardSpec[] = isRetail
    ? [
        {
          title: 'ยอดขายรวม (Gross Sales)',
          value: `฿${formatThb(metrics.recognizedRevenue)}`,
          subtitle: `${metrics.recognizedInvoiceCount} ออเดอร์ (รอรับชำระ ฿${formatThb(metrics.accountsReceivableGross, 0)})`,
          accent: 'border-l-brand-navy text-brand-navy',
          icon: Receipt,
        },
        {
          title: 'ยอดขายสุทธิ (Net Revenue)',
          value: `฿${formatThb(metrics.netRevenue)}`,
          subtitle: `หลังหัก GP (฿${formatThb(metrics.gpFeeTotal, 0)}) + ส่ง (฿${formatThb(metrics.shippingTotal, 0)}) + แอด (฿${formatThb(metrics.adSpendOrders, 0)})`,
          accent: 'border-l-sky-600 text-sky-700',
          icon: TrendingUp,
        },
        {
          title: 'กำไรขั้นต้น (Gross Profit)',
          value: `฿${formatThb(metrics.grossProfit)}`,
          subtitle: `หลังหักต้นทุนสินค้า COGS ฿${formatThb(metrics.cogsTotal)}`,
          accent: 'border-l-indigo-600 text-indigo-700',
          icon: Wallet,
        },
        {
          title: 'กำไรสุทธิหลัง OpEx (Net Profit)',
          value: `฿${formatThb(metrics.netProfitRetail)}`,
          subtitle: `หักค่าใช้จ่ายดำเนินงาน OpEx ฿${formatThb(metrics.totalOpex)}`,
          accent: 'border-l-brand-emerald text-brand-emerald',
          icon: Banknote,
        },
      ]
    : [
        {
          title: 'รายได้รับรู้ (เกณฑ์คงค้าง)',
          value: `฿${formatThb(metrics.recognizedRevenue)}`,
          subtitle: `นับ ${metrics.recognizedInvoiceCount} บิล (ไม่รวม Draft ${metrics.draftInvoiceCount} บิล)`,
          accent: 'border-l-brand-navy text-brand-navy',
          icon: FileCheck2,
        },
        {
          title: 'เงินสดรับเข้าบัญชีจริง (Cash Net)',
          value: `฿${formatThb(metrics.cashNetReceived)}`,
          subtitle: `จากยอดรับชำระแล้ว ฿${formatThb(metrics.cashGrossReceived, 0)} (ถูกหัก WHT ฿${formatThb(metrics.cashWhtDeducted, 0)})`,
          accent: 'border-l-sky-600 text-sky-700',
          icon: Banknote,
        },
        {
          title: 'ลูกหนี้ค้างรับ (Accounts Receivable)',
          value: `฿${formatThb(metrics.accountsReceivableGross)}`,
          subtitle: `ยอดสุทธิคาดว่าจะรับหลัง WHT ฿${formatThb(metrics.accountsReceivableNet)}`,
          accent: 'border-l-amber-500 text-amber-700',
          icon: Clock,
        },
        {
          title: 'กำไรสุทธิเกณฑ์คงค้าง (Accrual Net Profit)',
          value: `฿${formatThb(metrics.netProfitAccrual)}`,
          subtitle: `OpEx ฿${formatThb(metrics.totalOpex, 0)} · เงินสดคงเหลือหลังจ่าย ฿${formatThb(metrics.cashSurplusAfterOpex, 0)} · WHT สะสม ฿${formatThb(metrics.whtTotalRecognized, 0)}`,
          accent: 'border-l-brand-emerald text-brand-emerald',
          icon: TrendingUp,
        },
      ];

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.title}
            className={`bg-white rounded-xl border border-slate-200 border-l-4 ${card.accent.split(' ')[0]} p-4 shadow-sm`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">
                {card.title}
              </span>
              <Icon className={`w-4 h-4 ${card.accent.split(' ')[1]}`} />
            </div>
            <div className="mt-2 font-heading text-2xl font-bold text-slate-900">
              {card.value}
            </div>
            <div className="mt-1 text-xs text-slate-500 leading-relaxed">
              {card.subtitle}
            </div>
          </div>
        );
      })}
    </section>
  );
};
