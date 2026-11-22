import React from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import type { DashboardMetrics } from '../../types/solonexos';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
);

const PALETTE = [
  '#1B365D',
  '#059669',
  '#0284C7',
  '#D97706',
  '#7C3AED',
  '#E11D48',
  '#475569',
  '#0D9488',
  '#DB2777',
  '#4F46E5',
  '#CA8A04',
  '#65A30D',
];

export const RevenueExpenseChart: React.FC<{ metrics: DashboardMetrics }> = ({
  metrics,
}) => {
  const revLabels = metrics.revenueByChannel.map((b) =>
    b.label.length > 26 ? `${b.label.slice(0, 24)}…` : b.label,
  );
  const revValues = metrics.revenueByChannel.map((b) => b.amount);

  const expLabels = metrics.expenseByCategory.map((b) => b.label);
  const expValues = metrics.expenseByCategory.map((b) => b.amount);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <h3 className="font-heading text-sm font-bold text-slate-900 mb-3">
          โครงสร้างรายได้ตามลูกค้า / ช่องทางขาย (บาท)
        </h3>
        <div className="h-64">
          {revValues.length > 0 ? (
            <Bar
              data={{
                labels: revLabels,
                datasets: [
                  {
                    label: 'ยอดขาย/รายได้ (บาท)',
                    data: revValues,
                    backgroundColor: '#1B365D',
                    borderRadius: 6,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  y: { beginAtZero: true },
                },
              }}
            />
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              ยังไม่มีรายได้จากเอกสารที่ยืนยัน (Submitted/Paid)
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <h3 className="font-heading text-sm font-bold text-slate-900 mb-3">
          สัดส่วนค่าใช้จ่ายดำเนินงาน OpEx ตามหมวดหมู่ (บาท)
        </h3>
        <div className="h-64">
          {expValues.length > 0 ? (
            <Doughnut
              data={{
                labels: expLabels,
                datasets: [
                  {
                    data: expValues,
                    backgroundColor: PALETTE.slice(0, expValues.length),
                    borderWidth: 1,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    position: 'right',
                    labels: { boxWidth: 12, font: { size: 11 } },
                  },
                },
              }}
            />
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              ยังไม่มีรายจ่าย OpEx ในสมุดบัญชี
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
