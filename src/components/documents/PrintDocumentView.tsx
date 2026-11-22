import React from 'react';
import { formatThaiDate, formatThb } from '../../domain/formatters';
import { toThaiBahtText } from '../../domain/thaiBahtText';
import type {
  BusinessDocument,
  Customer,
  ShopSettings,
} from '../../types/solonexos';
import { MANDATORY_DISCLAIMER_TEXT } from '../layout/LegalDisclaimerFooter';

interface PrintDocumentViewProps {
  doc: BusinessDocument | null;
  settings: ShopSettings;
  customers: Customer[];
}

export const PrintDocumentView: React.FC<PrintDocumentViewProps> = ({
  doc,
  settings,
  customers,
}) => {
  if (!doc) {
    return null;
  }

  const customer = customers.find((c) => c.customer_id === doc.customer_id);
  const titleThai =
    doc.doc_type === 'QT'
      ? 'ใบเสนอราคา (QUOTATION)'
      : doc.status === 'Paid'
        ? 'ใบแจ้งหนี้ / ใบเสร็จรับเงิน (INVOICE / RECEIPT)'
        : 'ใบแจ้งหนี้ / ใบวางบิล (SALES INVOICE)';
  const whtPctLabel = Number((doc.wht_rate * 100).toFixed(2));

  return (
    <div className="print-only text-slate-900 text-sm leading-relaxed p-2">
      {doc.status === 'Draft' && (
        <div className="mb-3 px-3 py-1.5 rounded border-2 border-dashed border-amber-500 bg-amber-50 text-amber-900 text-xs font-bold text-center">
          DRAFT — เอกสารฉบับร่าง (ยังไม่ยืนยันทางบัญชีและยังไม่อ้างอิงการรับชำระเงิน)
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-start border-b-2 border-brand-navy pb-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-navy">
            {settings.shopName}
          </h1>
          <p className="text-xs text-slate-700 mt-1 max-w-md">{settings.address}</p>
          <p className="text-xs text-slate-700 mt-0.5">
            โทร: {settings.phone || '-'} · เลขประจำตัวผู้เสียภาษี:{' '}
            {settings.taxId || '-'}
          </p>
          <p className="text-xs text-slate-600">
            สถานะภาษีมูลค่าเพิ่ม:{' '}
            {settings.vatRegistered
              ? 'ผู้ประกอบการจดทะเบียน VAT (ใบแจ้งยอดเบื้องต้น — ไม่ใช่ใบกำกับภาษีตาม ม.86/4)'
              : 'ผู้ประกอบการนอกระบบ VAT (ไม่รวม VAT 7%)'}
          </p>
        </div>

        <div className="text-right">
          <div className="inline-block bg-brand-navy text-white px-4 py-1.5 rounded font-heading font-bold text-base">
            {titleThai}
          </div>
          <table className="mt-2 ml-auto text-xs">
            <tbody>
              <tr>
                <td className="pr-3 text-slate-500">เลขที่เอกสาร:</td>
                <td className="font-bold text-slate-900">{doc.doc_id}</td>
              </tr>
              <tr>
                <td className="pr-3 text-slate-500">วันที่เอกสาร:</td>
                <td className="font-semibold">{formatThaiDate(doc.date)}</td>
              </tr>
              <tr>
                <td className="pr-3 text-slate-500">ครบกำหนดชำระ:</td>
                <td className="font-semibold">{formatThaiDate(doc.due_date)}</td>
              </tr>
              <tr>
                <td className="pr-3 text-slate-500">สถานะ:</td>
                <td className="font-semibold">{doc.status}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Box */}
      <div className="mt-4 p-3 rounded border border-slate-300 bg-slate-50/50 text-xs">
        <div className="font-bold text-slate-800">ลูกค้า / ผู้รับเอกสาร:</div>
        <div className="text-sm font-bold text-slate-900 mt-0.5">
          {doc.customer_name} ({doc.customer_id})
        </div>
        <div className="text-slate-700 mt-0.5">
          เลขประจำตัวผู้เสียภาษี: {customer?.tax_id || '-'} · จังหวัด:{' '}
          {customer?.province || '-'} · โทร: {customer?.phone || '-'}
        </div>
      </div>

      {/* Line Items Table */}
      <table className="w-full mt-4 border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100 border-y border-slate-400 text-slate-800">
            <th className="py-2 px-2 text-center w-10">#</th>
            <th className="py-2 px-2 text-left">รหัส / รายการสินค้าหรือบริการ</th>
            <th className="py-2 px-2 text-right w-20">จำนวน</th>
            <th className="py-2 px-2 text-right w-28">ราคาต่อหน่วย</th>
            <th className="py-2 px-2 text-right w-32">จำนวนเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((line, index) => (
            <tr key={`${line.item_id}-${index}`} className="border-b border-slate-200">
              <td className="py-2 px-2 text-center">{index + 1}</td>
              <td className="py-2 px-2">
                <div className="font-semibold text-slate-900">{line.item_name}</div>
                <div className="text-[11px] text-slate-500">รหัส: {line.item_id}</div>
              </td>
              <td className="py-2 px-2 text-right">{line.qty}</td>
              <td className="py-2 px-2 text-right">{formatThb(line.unit_price)}</td>
              <td className="py-2 px-2 text-right font-semibold">
                {formatThb(line.line_total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Summary & Thai BahtText */}
      <div className="mt-4 flex justify-between items-start gap-6 break-inside-avoid">
        <div className="flex-1 p-3 rounded border border-slate-300 text-xs">
          <div className="text-slate-500">จำนวนเงินตัวอักษร (มูลค่ารวมก่อนหัก ณ ที่จ่าย):</div>
          <div className="font-bold text-slate-900 text-sm mt-1">
            ({toThaiBahtText(doc.gross_amount)})
          </div>
          {doc.wht_amount > 0 && (
            <div className="text-[11px] text-amber-800 mt-1">
              ยอดโอนสุทธิหลังหัก ณ ที่จ่าย: ({toThaiBahtText(doc.net_receivable)})
            </div>
          )}
          {doc.notes && (
            <div className="mt-2 text-slate-600">หมายเหตุเอกสาร: {doc.notes}</div>
          )}
        </div>

        <table className="w-72 text-xs border-collapse">
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="py-1.5 text-slate-600">รวมเป็นเงิน (Gross Amount)</td>
              <td className="py-1.5 text-right font-semibold">
                ฿{formatThb(doc.gross_amount)}
              </td>
            </tr>
            {doc.wht_amount > 0 && (
              <tr className="border-b border-slate-200 text-amber-800">
                <td className="py-1.5">
                  หักภาษี ณ ที่จ่าย ({whtPctLabel}%)
                </td>
                <td className="py-1.5 text-right font-semibold">
                  -฿{formatThb(doc.wht_amount)}
                </td>
              </tr>
            )}
            <tr className="border-b-2 border-brand-navy text-sm font-bold text-brand-navy">
              <td className="py-2">ยอดสุทธิที่ต้องชำระ (Net Total)</td>
              <td className="py-2 text-right">฿{formatThb(doc.net_receivable)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Signatures */}
      <div className="mt-10 grid grid-cols-2 gap-12 text-center text-xs break-inside-avoid">
        <div className="pt-8 border-t border-slate-400">
          <div>ผู้เสนอราคา / ผู้รับเงิน ({settings.ownerName || settings.shopName})</div>
          <div className="text-slate-500 mt-1">วันที่ ........../........../..........</div>
        </div>
        <div className="pt-8 border-t border-slate-400">
          <div>ผู้สั่งซื้อ / ผู้อนุมัติ ({doc.customer_name})</div>
          <div className="text-slate-500 mt-1">วันที่ ........../........../..........</div>
        </div>
      </div>

      {/* Mandatory Human-in-the-Loop Legal Disclaimer */}
      <div className="mt-8 pt-3 border-t border-slate-300 text-[10px] text-slate-600 break-inside-avoid">
        {MANDATORY_DISCLAIMER_TEXT}
      </div>
    </div>
  );
};
