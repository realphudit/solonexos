import React from 'react';
import { AlertTriangle, Printer, X } from 'lucide-react';
import { round2 } from '../../domain/calculations';
import { formatThaiDate, formatThb } from '../../domain/formatters';
import { toThaiBahtText } from '../../domain/thaiBahtText';
import { WHT_OUTBOUND_INCOME_TYPES } from '../../domain/thaiTaxReports';
import type { LedgerEntry, ShopSettings } from '../../types/solonexos';
import { MANDATORY_DISCLAIMER_TEXT } from '../layout/LegalDisclaimerFooter';

interface Certificate50TawiPaperProps {
  entry: LedgerEntry;
  settings: ShopSettings;
}

const Certificate50TawiPaper: React.FC<Certificate50TawiPaperProps> = ({
  entry,
  settings,
}) => {
  const formType = entry.wht_form_type === 'PND53' ? 'PND53' : 'PND3';
  const whtRate =
    entry.wht_rate !== undefined
      ? entry.wht_rate
      : entry.amount > 0
        ? entry.wht_amount / entry.amount
        : 0;
  const whtPctLabel = Number((whtRate * 100).toFixed(2));
  const incomeTypeLabel =
    entry.wht_income_type || WHT_OUTBOUND_INCOME_TYPES[0].label;
  const vatAmt = round2(entry.vat_amount ?? 0);
  const netPaid = round2(
    Math.max(0, entry.amount + vatAmt - (entry.wht_amount || 0)),
  );
  const certNo = entry.wht_cert_no || entry.entry_id;
  const branchLabel =
    !settings.branchCode || settings.branchCode === '00000'
      ? 'สำนักงานใหญ่ (00000)'
      : `สาขา ${settings.branchCode}`;

  return (
    <div className="bg-white text-slate-900 text-xs leading-relaxed border border-slate-400 p-5 rounded-sm space-y-3">
      {/* Header */}
      <div className="flex justify-between items-start gap-4 border-b-2 border-brand-navy pb-3">
        <div>
          <div className="text-[11px] font-semibold text-slate-600">
            ฉบับที่ 1 (สำหรับผู้ถูกหักภาษี ณ ที่จ่าย ใช้แนบพร้อมกับแบบแสดงรายการภาษี)
          </div>
          <h1 className="font-heading text-lg font-bold text-brand-navy mt-0.5">
            หนังสือรับรองการหักภาษี ณ ที่จ่าย
          </h1>
          <div className="text-[11px] text-slate-700">
            ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร
          </div>
        </div>
        <div className="text-right border border-slate-300 rounded px-3 py-2 bg-slate-50 shrink-0">
          <div className="text-[11px] text-slate-500">เลขที่หนังสือรับรอง</div>
          <div className="font-mono font-bold text-sm text-brand-navy">
            {certNo}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            วันที่จ่ายเงิน: <span className="font-semibold">{formatThaiDate(entry.date)}</span>
          </div>
        </div>
      </div>

      {/* Section 1: Payer */}
      <div className="p-3 rounded border border-slate-300 space-y-1">
        <div className="flex flex-wrap justify-between gap-2">
          <span className="font-bold text-brand-navy">
            ส่วนที่ 1: ผู้มีหน้าที่หักภาษี ณ ที่จ่าย (ผู้จ่ายเงิน)
          </span>
          <span className="font-mono text-slate-800">
            เลขประจำตัวผู้เสียภาษี: <strong>{settings.taxId || '-'}</strong> · {branchLabel}
          </span>
        </div>
        <div className="font-semibold text-slate-900 text-sm">
          {settings.shopName}
          {settings.ownerName ? ` (${settings.ownerName})` : ''}
        </div>
        <div className="text-slate-700">
          ที่อยู่: {settings.address || '-'} · โทร: {settings.phone || '-'}
        </div>
      </div>

      {/* Section 2: Payee */}
      <div className="p-3 rounded border border-slate-300 bg-slate-50/40 space-y-1">
        <div className="flex flex-wrap justify-between gap-2">
          <span className="font-bold text-brand-navy">
            ส่วนที่ 2: ผู้ถูกหักภาษี ณ ที่จ่าย (ผู้รับเงิน / Outsource)
          </span>
          <span className="font-mono text-slate-800">
            เลขประจำตัวผู้เสียภาษี / ปชช.:{' '}
            <strong>{entry.vendor_tax_id || 'ยังไม่ระบุ (กรุณาตรวจสอบ)'}</strong>
          </span>
        </div>
        <div className="font-semibold text-slate-900 text-sm">
          {entry.vendor_name || entry.description || '-'}
        </div>
        <div className="text-slate-700">
          ที่อยู่ผู้รับเงิน: {entry.vendor_address || '-'}
        </div>
      </div>

      {/* Form Type Checkbox */}
      <div className="p-2.5 rounded border border-slate-300 flex flex-wrap items-center justify-between gap-3">
        <div className="font-bold text-slate-800">
          แบบแสดงรายการที่ยื่นนำส่ง (ลำดับที่ 1 ในแบบ):
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span
              className={`inline-flex items-center justify-center w-4 h-4 border border-slate-700 rounded-sm text-[11px] font-bold ${
                formType === 'PND3'
                  ? 'bg-brand-navy text-white'
                  : 'bg-white text-transparent'
              }`}
            >
              ✓
            </span>
            (4) ภ.ง.ด.3 (บุคคลธรรมดา / ฟรีแลนซ์)
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span
              className={`inline-flex items-center justify-center w-4 h-4 border border-slate-700 rounded-sm text-[11px] font-bold ${
                formType === 'PND53'
                  ? 'bg-brand-navy text-white'
                  : 'bg-white text-transparent'
              }`}
            >
              ✓
            </span>
            (7) ภ.ง.ด.53 (นิติบุคคล / บจก. / หจก.)
          </span>
        </div>
      </div>

      {/* Income & Tax Table */}
      <table className="w-full border-collapse border border-slate-400 text-xs">
        <thead>
          <tr className="bg-slate-100 text-slate-800">
            <th className="border border-slate-300 py-2 px-2 text-left">
              ประเภทเงินได้พึงประเมินที่จ่าย / รายละเอียด
            </th>
            <th className="border border-slate-300 py-2 px-2 text-center w-24">
              วัน เดือน ปี ที่จ่าย
            </th>
            <th className="border border-slate-300 py-2 px-2 text-right w-28">
              จำนวนเงินที่จ่าย (บาท)
            </th>
            <th className="border border-slate-300 py-2 px-2 text-right w-16">
              อัตรา (%)
            </th>
            <th className="border border-slate-300 py-2 px-2 text-right w-28">
              ภาษีที่หักนำส่ง (บาท)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-slate-300 py-2.5 px-2 align-top">
              <div className="font-semibold text-slate-900">{incomeTypeLabel}</div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                รายละเอียด: {entry.description}
                {entry.tax_invoice_no ? ` · อ้างอิงบิล: ${entry.tax_invoice_no}` : ''}
              </div>
            </td>
            <td className="border border-slate-300 py-2.5 px-2 text-center align-top whitespace-nowrap">
              {formatThaiDate(entry.date)}
            </td>
            <td className="border border-slate-300 py-2.5 px-2 text-right align-top font-semibold">
              {formatThb(entry.amount)}
            </td>
            <td className="border border-slate-300 py-2.5 px-2 text-right align-top">
              {whtPctLabel}%
            </td>
            <td className="border border-slate-300 py-2.5 px-2 text-right align-top font-bold text-brand-navy">
              {formatThb(entry.wht_amount)}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr className="bg-slate-50 font-bold">
            <td colSpan={2} className="border border-slate-300 py-2 px-2 text-right">
              รวมเงินที่จ่ายและภาษีที่หักนำส่ง
            </td>
            <td className="border border-slate-300 py-2 px-2 text-right">
              ฿{formatThb(entry.amount)}
            </td>
            <td className="border border-slate-300 py-2 px-2 text-right">-</td>
            <td className="border border-slate-300 py-2 px-2 text-right text-brand-navy">
              ฿{formatThb(entry.wht_amount)}
            </td>
          </tr>
        </tfoot>
      </table>

      {/* Thai BahtText & Net Transfer Breakdown */}
      <div className="p-2.5 rounded border border-slate-300 bg-amber-50/50 space-y-1">
        <div className="flex flex-wrap justify-between gap-2">
          <span className="font-semibold text-slate-700">
            รวมเงินภาษีที่หักและนำส่งไว้ (ตัวอักษร):
          </span>
          <span className="font-bold text-slate-900">
            ({toThaiBahtText(entry.wht_amount)})
          </span>
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-600 pt-1 border-t border-amber-200/70">
          <span>
            สรุปการโอนเงินให้ผู้รับจ้าง: ฐานค่าจ้าง ฿{formatThb(entry.amount)}
            {vatAmt > 0 ? ` + VAT 7% ฿${formatThb(vatAmt)}` : ''} - หัก ณ ที่จ่าย ฿
            {formatThb(entry.wht_amount)}
          </span>
          <span className="font-bold text-emerald-800">
            ยอดโอนสุทธิ: ฿{formatThb(netPaid)}
          </span>
        </div>
      </div>

      {/* Payer Status & Signatures */}
      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div>
          <strong>ผู้จ่ายเงิน:</strong>{' '}
          <span className="inline-flex items-center gap-1 font-semibold">
            <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-slate-700 bg-brand-navy text-white text-[10px] font-bold">
              ✓
            </span>
            (1) หัก ณ ที่จ่าย
          </span>
        </div>
        <div className="text-slate-600">
          กำหนดยื่นนำส่ง {formType === 'PND53' ? 'ภ.ง.ด.53' : 'ภ.ง.ด.3'} ภายในวันที่ 7 ของเดือนถัดไป (หรือวันที่ 15 ถ้ายื่น e-Filing)
        </div>
      </div>

      <div className="pt-4 grid grid-cols-2 gap-10 text-center text-xs break-inside-avoid">
        <div className="pt-7 border-t border-slate-400">
          <div className="font-semibold">
            ลงชื่อ ...................................................... ผู้จ่ายเงิน
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            ({settings.ownerName || settings.shopName})
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            วันที่ออกหนังสือรับรอง: {formatThaiDate(entry.date)}
          </div>
        </div>
        <div className="pt-7 border-t border-slate-400">
          <div className="font-semibold">
            ลงชื่อ ...................................................... ผู้รับเงิน / ผู้รับเอกสาร
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            ({entry.vendor_name || 'ผู้รับจ้าง'})
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            วันที่ ........../........../..........
          </div>
        </div>
      </div>

      {/* Mandatory Human-in-the-Loop Disclaimer */}
      <div className="pt-2.5 border-t border-slate-300 text-[10px] text-slate-600 break-inside-avoid">
        <strong>[HUMAN-VERIFY]</strong> กรุณาตรวจสอบเลขประจำตัวผู้เสียภาษี 13 หลักของคู่ค้า อัตราหัก ณ ที่จ่าย (1% / 2% / 3% / 5%) และความถูกต้องของแบบ ภ.ง.ด.3 / ภ.ง.ด.53 ก่อนลงนามและยื่นนำส่งกรมสรรพากร · {MANDATORY_DISCLAIMER_TEXT}
      </div>
    </div>
  );
};

interface Print50TawiViewProps {
  entry: LedgerEntry | null;
  settings: ShopSettings;
}

export const Print50TawiView: React.FC<Print50TawiViewProps> = ({
  entry,
  settings,
}) => {
  if (!entry) return null;
  return (
    <div className="print-only p-2">
      <Certificate50TawiPaper entry={entry} settings={settings} />
    </div>
  );
};

interface Wht50TawiPreviewModalProps {
  open: boolean;
  entry: LedgerEntry | null;
  settings: ShopSettings;
  onPrint: (entry: LedgerEntry) => void;
  onClose: () => void;
}

export const Wht50TawiPreviewModal: React.FC<Wht50TawiPreviewModalProps> = ({
  open,
  entry,
  settings,
  onPrint,
  onClose,
}) => {
  if (!open || !entry) return null;
  const missingTaxInfo = !settings.taxId?.trim() || !entry.vendor_tax_id?.trim();

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-100 rounded-2xl border border-slate-300 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-white rounded-t-2xl border-b border-slate-200">
          <div>
            <h3 className="font-heading font-bold text-sm text-brand-navy">
              ตัวอย่างหนังสือรับรอง 50 ทวิ (ขนาด A4 สำหรับพิมพ์ / บันทึก PDF)
            </h3>
            <p className="text-[11px] text-slate-500">
              เลขที่ {entry.wht_cert_no || entry.entry_id} · ยื่นแบบ{' '}
              {entry.wht_form_type === 'PND53' ? 'ภ.ง.ด.53 (นิติบุคคล)' : 'ภ.ง.ด.3 (บุคคลธรรมดา)'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPrint(entry)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-navy text-white text-xs font-semibold hover:bg-brand-navy-dark shadow-sm"
            >
              <Printer className="w-4 h-4" /> พิมพ์ / บันทึก PDF (A4)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="ปิดตัวอย่าง 50 ทวิ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-3">
          {missingTaxInfo && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {!settings.taxId?.trim() &&
                  'ยังไม่ได้กรอกเลขผู้เสียภาษีของร้าน (ตั้งค่าได้ในหน้า Settings) '}
                {!entry.vendor_tax_id?.trim() &&
                  'ยังไม่ได้ระบุเลขผู้เสียภาษี / บัตรประชาชนของผู้รับจ้าง (ควรระบุก่อนยื่น ภ.ง.ด.3/53 จริง)'}
              </span>
            </div>
          )}
          <Certificate50TawiPaper entry={entry} settings={settings} />
        </div>
      </div>
    </div>
  );
};
