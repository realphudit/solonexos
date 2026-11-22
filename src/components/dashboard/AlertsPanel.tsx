import React from 'react';
import { AlertCircle, Clock, PackageX, TrendingDown, CheckCircle2 } from 'lucide-react';
import { formatThaiDate, formatThb } from '../../domain/formatters';
import type { AlertSummary, BusinessMode } from '../../types/solonexos';

export const AlertsPanel: React.FC<{
  alerts: AlertSummary;
  mode: BusinessMode;
}> = ({ alerts, mode }) => {
  if (alerts.totalAlertCount === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center gap-3 text-sm text-emerald-700">
        <CheckCircle2 className="w-5 h-5 shrink-0" />
        <span>ไม่พบรายการแจ้งเตือนความเสี่ยงทางการเงินหรือสต็อกสินค้าในขณะนี้</span>
      </div>
    );
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Overdue >15 days */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-heading text-sm font-bold text-slate-900">
            <Clock className="w-4 h-4 text-amber-600" />
            บิลค้างชำระเกิน 15 วัน
          </div>
          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900">
            {alerts.overdueInvoices.length} รายการ
          </span>
        </div>
        {alerts.overdueInvoices.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">ไม่มีลูกหนี้เกินกำหนด 15 วัน</p>
        ) : (
          <div className="mt-3 space-y-2">
            {alerts.overdueInvoices.map((inv) => (
              <div
                key={inv.doc_id}
                className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs"
              >
                <div className="flex justify-between font-bold text-amber-950">
                  <span>{inv.doc_id}</span>
                  <span>฿{formatThb(inv.gross_amount, 0)}</span>
                </div>
                <div className="text-amber-800 truncate">{inv.customer_name}</div>
                <div className="text-[11px] text-amber-700 mt-0.5">
                  ออกบิล {formatThaiDate(inv.date)} · เลยกำหนด {inv.days_past_due} วัน (รวม {inv.days_outstanding} วัน)
                </div>
              </div>
            ))}
            <div className="text-right text-xs font-bold text-amber-900">
              รวมยอดเสี่ยงค้างรับ: ฿{formatThb(alerts.overdueTotalGross)}
            </div>
          </div>
        )}
      </div>

      {/* Low stock (relevant in retail) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-heading text-sm font-bold text-slate-900">
            <PackageX className="w-4 h-4 text-rose-600" />
            สต็อกต่ำกว่าจุดสั่งซื้อซ้ำ
          </div>
          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
            {alerts.lowStockItems.length} SKU
          </span>
        </div>
        {mode === 'service' && alerts.lowStockItems.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            โหมดงานบริการไม่มีการติดตามสต็อกสินค้า
          </p>
        ) : alerts.lowStockItems.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">สต็อกทุกรายการอยู่ในระดับปลอดภัย</p>
        ) : (
          <div className="mt-3 space-y-2">
            {alerts.lowStockItems.map((it) => (
              <div
                key={it.item_id}
                className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs"
              >
                <div className="flex justify-between font-bold text-rose-950">
                  <span>{it.item_id}</span>
                  <span>
                    คงเหลือ {it.current_stock} / จุดสั่ง {it.reorder_point} {it.unit}
                  </span>
                </div>
                <div className="text-rose-800 truncate">{it.name}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Negative Margin Orders */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-heading text-sm font-bold text-slate-900">
            <TrendingDown className="w-4 h-4 text-rose-600" />
            ออเดอร์ขาดทุนหลังหัก GP/แอด/COGS
          </div>
          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
            {alerts.negativeMarginOrders.length} ออเดอร์
          </span>
        </div>
        {alerts.negativeMarginOrders.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            ไม่มีบิล/ออเดอร์ที่กำไรขั้นต้นติดลบ
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {alerts.negativeMarginOrders.map((ord) => (
              <div
                key={ord.doc_id}
                className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs"
              >
                <div className="flex justify-between font-bold text-rose-950">
                  <span>{ord.doc_id}</span>
                  <span>ขาดทุน -฿{formatThb(Math.abs(ord.net_contribution), 0)}</span>
                </div>
                <div className="text-rose-800 truncate">{ord.customer_name}</div>
                <div className="text-[11px] text-rose-700 mt-0.5 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  ขาย ฿{formatThb(ord.gross_sales, 0)} · GP+ส่ง+แอด+COGS ฿
                  {formatThb(
                    ord.gp_fee + ord.shipping_cost + ord.ad_spend + ord.cogs,
                    0,
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
