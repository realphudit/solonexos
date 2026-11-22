import React from 'react';
import type { DocStatus, LedgerStatus } from '../../types/solonexos';

const STATUS_STYLES: Record<string, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-300',
  Submitted: 'bg-amber-50 text-amber-800 border-amber-300',
  Partial: 'bg-sky-50 text-sky-800 border-sky-300',
  Paid: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-300',
};

const STATUS_LABELS: Record<string, string> = {
  Draft: 'ฉบับร่าง (Draft)',
  Submitted: 'ยืนยันแล้ว (Submitted)',
  Partial: 'ชำระบางส่วน (Partial)',
  Paid: 'ชำระแล้ว (Paid)',
  Cancelled: 'ยกเลิก (Cancelled)',
};

export const StatusBadge: React.FC<{ status: DocStatus | LedgerStatus }> = ({
  status,
}) => {
  const style = STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700';
  const label = STATUS_LABELS[status] ?? status;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style}`}
    >
      {label}
    </span>
  );
};
