import React from 'react';
import { Award, Users } from 'lucide-react';
import { formatThb } from '../../domain/formatters';
import type {
  BusinessMode,
  TopCustomerMetric,
  TopItemMetric,
} from '../../types/solonexos';

interface TopRankingsPanelProps {
  topItems: TopItemMetric[];
  topCustomers: TopCustomerMetric[];
  businessMode: BusinessMode;
}

export const TopRankingsPanel: React.FC<TopRankingsPanelProps> = ({
  topItems,
  topCustomers,
  businessMode,
}) => {
  const maxItemRevenue = Math.max(1, ...topItems.map((it) => it.revenue));
  const maxCustRevenue = Math.max(1, ...topCustomers.map((c) => c.revenue));

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Top 5 Items */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center gap-2 font-heading text-sm font-bold text-slate-900 mb-3">
          <Award className="w-4 h-4 text-brand-emerald" />
          Top 5 {businessMode === 'retail' ? 'สินค้าขายดี' : 'บริการยอดนิยม'}
        </div>
        {topItems.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            ยังไม่มียอดขายในช่วงเวลาที่เลือก
          </div>
        ) : (
          <div className="space-y-3">
            {topItems.map((it, idx) => {
              const pct = Math.max(
                6,
                Math.round((it.revenue / maxItemRevenue) * 100),
              );
              return (
                <div key={it.item_id} className="text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-[10px] shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-slate-900 truncate">
                        {it.item_name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        ({it.item_id})
                      </span>
                    </div>
                    <div className="text-right whitespace-nowrap shrink-0">
                      <span className="font-bold text-brand-navy">
                        ฿{formatThb(it.revenue)}
                      </span>
                      <span className="text-[10px] text-slate-500 ml-1.5">
                        · {it.qty} หน่วย
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-emerald"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Top 5 Customers */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center gap-2 font-heading text-sm font-bold text-slate-900 mb-3">
          <Users className="w-4 h-4 text-brand-navy" />
          Top 5 ลูกค้ายอดขายสูงสุด
        </div>
        {topCustomers.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            ยังไม่มียอดขายลูกค้าในช่วงเวลาที่เลือก
          </div>
        ) : (
          <div className="space-y-3">
            {topCustomers.map((cust, idx) => {
              const pct = Math.max(
                6,
                Math.round((cust.revenue / maxCustRevenue) * 100),
              );
              return (
                <div
                  key={cust.customer_id || cust.customer_name}
                  className="text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-sky-100 text-brand-navy font-bold text-[10px] shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-slate-900 truncate">
                        {cust.customer_name}
                      </span>
                    </div>
                    <div className="text-right whitespace-nowrap shrink-0">
                      <span className="font-bold text-brand-navy">
                        ฿{formatThb(cust.revenue)}
                      </span>
                      <span className="text-[10px] text-slate-500 ml-1.5">
                        · {cust.docCount} บิล
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-navy"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
