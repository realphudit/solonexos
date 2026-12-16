import React from 'react';
import {
  getDocumentPaymentProgress,
  getDocumentVatBreakdown,
} from '../../domain/calculations';
import { formatThaiDate, formatThb } from '../../domain/formatters';
import { toThaiBahtText } from '../../domain/thaiBahtText';
import type {
  BusinessDocument,
  Customer,
  ShopSettings,
} from '../../types/solonexos';
import { PromptPayQrCard } from '../common/PromptPayQrCard';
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
  const vatInfo = getDocumentVatBreakdown(doc);
  const hasVat = vatInfo.vatAmount > 0;
  const sellerBranchLabel =
    !settings.branchCode || settings.branchCode === '00000'
      ? 'สำนักงานใหญ่ (00000)'
      : `สาขา ${settings.branchCode}`;
  const titleThai =
    doc.doc_type === 'QT'
      ? 'ใบเสนอราคา (QUOTATION)'
      : doc.doc_type === 'CN'
        ? hasVat
          ? 'ใบลดหนี้ VAT (ร่าง/ภายใน — CREDIT NOTE)'
          : 'ใบลดหนี้ / ปรับลดยอด (CREDIT NOTE)'
        : hasVat
          ? doc.status === 'Paid'
            ? 'ใบแจ้งหนี้ / ใบกำกับภาษี / ใบเสร็จ (ร่าง/ภายใน)'
            : 'ใบแจ้งหนี้ / ใบกำกับภาษี (ร่าง/ภายใน — TAX INVOICE DRAFT)'
          : doc.status === 'Paid'
            ? 'ใบแจ้งหนี้ / ใบเสร็จรับเงิน (INVOICE / RECEIPT)'
            : doc.status === 'Partial'
              ? 'ใบแจ้งหนี้ / ใบรับเงินมัดจำ (PARTIAL INVOICE)'
              : 'ใบแจ้งหนี้ / ใบวางบิล (SALES INVOICE)';
  const whtPctLabel = Number((doc.wht_rate * 100).toFixed(2));
  const progress = getDocumentPaymentProgress(doc);
  const showPaymentBox =
    doc.doc_type === 'INV' &&
    doc.status !== 'Paid' &&
    doc.status !== 'Cancelled' &&
    Boolean(
      settings.bankName ||
        settings.bankAccountNo ||
        settings.promptPayId,
    );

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
            {(settings.vatRegistered || settings.branchCode) && (
              <> · {sellerBranchLabel}</>
            )}
          </p>
          <p className="text-xs text-slate-600">
            สถานะภาษีมูลค่าเพิ่ม:{' '}
            {settings.vatRegistered
              ? 'ผู้ประกอบการจดทะเบียน VAT 7% (เอกสารเตรียมข้อมูลภาษี — ยังไม่ใช่ e-Tax Invoice ลงลายมือชื่อ CA ตาม ม.86/4)'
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
              {doc.source_inv_id && (
                <tr>
                  <td className="pr-3 text-slate-500">อ้างอิงบิลเดิม:</td>
                  <td className="font-semibold text-slate-900">
                    {doc.source_inv_id}
                  </td>
                </tr>
              )}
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
          เลขประจำตัวผู้เสียภาษี: {customer?.tax_id || '-'} · สาขา:{' '}
          {customer?.branch_code || '00000'} · จังหวัด:{' '}
          {customer?.province || '-'} · โทร: {customer?.phone || '-'}
        </div>
        {customer?.address && (
          <div className="text-slate-700 mt-0.5">ที่อยู่: {customer.address}</div>
        )}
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
        <div className="flex-1 p-3 rounded border border-slate-300 text-xs space-y-1">
          <div className="text-slate-500">
            จำนวนเงินตัวอักษร (
            {doc.doc_type === 'CN'
              ? hasVat
                ? 'ยอดลดหนี้รวม VAT'
                : 'ยอดลดหนี้รวม'
              : hasVat
                ? 'รวมมูลค่าทั้งสิ้น (รวม VAT)'
                : 'มูลค่ารวมก่อนหัก ณ ที่จ่าย'}
            ):
          </div>
          <div className="font-bold text-slate-900 text-sm">
            ({toThaiBahtText(vatInfo.grandTotal)})
          </div>
          {doc.wht_amount > 0 && (
            <div className="text-[11px] text-amber-800">
              ยอดสุทธิหลังหัก ณ ที่จ่าย: ({toThaiBahtText(doc.net_receivable)})
            </div>
          )}
          {doc.notes && (
            <div className="pt-1 text-slate-600">หมายเหตุเอกสาร: {doc.notes}</div>
          )}
        </div>

        <table className="w-72 text-xs border-collapse">
          <tbody>
            {(doc.discount_amount ?? 0) > 0 && (
              <>
                <tr className="border-b border-slate-200">
                  <td className="py-1.5 text-slate-600">รวมเป็นเงินก่อนส่วนลด</td>
                  <td className="py-1.5 text-right font-semibold">
                    ฿
                    {formatThb(
                      doc.subtotal_before_discount ??
                        doc.gross_amount + (doc.discount_amount ?? 0),
                    )}
                  </td>
                </tr>
                <tr className="border-b border-slate-200 text-rose-700">
                  <td className="py-1.5">
                    ส่วนลด
                    {doc.discount_type === 'percent' && doc.discount_value
                      ? ` (${doc.discount_value}%)`
                      : ''}
                  </td>
                  <td className="py-1.5 text-right font-semibold">
                    -฿{formatThb(doc.discount_amount ?? 0)}
                  </td>
                </tr>
              </>
            )}
            <tr className="border-b border-slate-200">
              <td className="py-1.5 text-slate-600">
                {doc.doc_type === 'CN'
                  ? hasVat
                    ? 'มูลค่าลดหนี้ก่อน VAT'
                    : 'มูลค่าลดหนี้ (Credit)'
                  : hasVat
                    ? 'มูลค่าสินค้า/บริการก่อน VAT'
                    : 'รวมเป็นเงิน (Gross Amount)'}
              </td>
              <td className="py-1.5 text-right font-semibold">
                ฿{formatThb(doc.gross_amount)}
              </td>
            </tr>
            {hasVat && (
              <>
                <tr className="border-b border-slate-200 text-sky-900">
                  <td className="py-1.5">
                    ภาษีมูลค่าเพิ่ม (VAT{' '}
                    {Number((vatInfo.vatRate * 100).toFixed(2))}%)
                  </td>
                  <td className="py-1.5 text-right font-semibold">
                    ฿{formatThb(vatInfo.vatAmount)}
                  </td>
                </tr>
                <tr className="border-b border-slate-300 font-semibold text-slate-900">
                  <td className="py-1.5">
                    รวมมูลค่าทั้งสิ้น
                    {doc.vat_price_mode === 'included'
                      ? ' (ราคารวม VAT แล้ว)'
                      : ' (Grand Total)'}
                  </td>
                  <td className="py-1.5 text-right">
                    ฿{formatThb(vatInfo.grandTotal)}
                  </td>
                </tr>
              </>
            )}
            {doc.wht_amount > 0 && (
              <tr className="border-b border-slate-200 text-amber-800">
                <td className="py-1.5">
                  หักภาษี ณ ที่จ่าย ({whtPctLabel}%{hasVat ? ' จากฐานก่อน VAT' : ''})
                </td>
                <td className="py-1.5 text-right font-semibold">
                  -฿{formatThb(doc.wht_amount)}
                </td>
              </tr>
            )}
            <tr className="border-b-2 border-brand-navy text-sm font-bold text-brand-navy">
              <td className="py-2">
                {doc.doc_type === 'CN' ? 'ยอดลดหนี้สุทธิ' : 'ยอดสุทธิที่ต้องชำระ (Net Total)'}
              </td>
              <td className="py-2 text-right">฿{formatThb(doc.net_receivable)}</td>
            </tr>
            {doc.status === 'Partial' && (
              <>
                <tr className="border-b border-slate-200 text-emerald-700">
                  <td className="py-1">ชำระ/มัดจำแล้ว</td>
                  <td className="py-1 text-right font-semibold">
                    -฿{formatThb(progress.paidNet)}
                  </td>
                </tr>
                <tr className="font-bold text-brand-navy">
                  <td className="py-1.5">ยอดคงเหลือต้องชำระ</td>
                  <td className="py-1.5 text-right">
                    ฿{formatThb(progress.remainingNet)}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>

      {/* Payment History & Bank / PromptPay QR Block */}
      {(doc.payments?.length || showPaymentBox) && (
        <div className="mt-4 flex justify-between items-start gap-4 p-3 rounded border border-slate-300 bg-slate-50/40 text-xs break-inside-avoid">
          <div className="flex-1 space-y-1.5">
            {showPaymentBox && (
              <div>
                <div className="font-bold text-brand-navy">
                  ช่องทางชำระเงิน / โอนเข้าบัญชี
                </div>
                <div className="text-slate-800 mt-0.5">
                  ธนาคาร: <strong>{settings.bankName || '-'}</strong> · เลขที่บัญชี:{' '}
                  <strong className="font-mono">{settings.bankAccountNo || '-'}</strong>
                </div>
                <div className="text-slate-700">
                  ชื่อบัญชี: {settings.bankAccountName || settings.shopName}
                  {settings.promptPayId ? ` · PromptPay: ${settings.promptPayId}` : ''}
                </div>
                <div className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                  ยอดโอนงวดนี้: ฿{formatThb(progress.remainingNet)}
                </div>
              </div>
            )}

            {doc.payments && doc.payments.length > 0 && (
              <div className="pt-1 border-t border-slate-200">
                <div className="font-bold text-slate-700">
                  ประวัติการรับชำระ ({doc.payments.length} งวด)
                </div>
                <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                  {doc.payments.map((p) => (
                    <li key={p.payment_id}>
                      • {formatThaiDate(p.date)} — รับสุทธิ ฿{formatThb(p.amount_net)} (ฐาน ฿
                      {formatThb(p.amount_gross)}, {p.method})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {showPaymentBox && settings.promptPayId && (
            <PromptPayQrCard
              promptPayId={settings.promptPayId}
              amount={progress.remainingNet > 0 ? progress.remainingNet : undefined}
              sizePx={96}
            />
          )}
        </div>
      )}

      {/* Signatures */}
      <div className="mt-8 grid grid-cols-2 gap-12 text-center text-xs break-inside-avoid">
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
      <div className="mt-6 pt-3 border-t border-slate-300 text-[10px] text-slate-600 break-inside-avoid">
        {MANDATORY_DISCLAIMER_TEXT}
      </div>
    </div>
  );
};
