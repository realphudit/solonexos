import React, { useMemo, useState } from 'react';
import { AlertCircle, Lock, Plus, Trash2, X, Zap } from 'lucide-react';
import { getTodayYmd } from '../../domain/calculations';
import {
  addDaysYmd,
  assertSafeDocId,
  generateNextId,
  recalculateDocumentTotals,
  type CashSaleInput,
} from '../../domain/documentLifecycle';
import { formatThb } from '../../domain/formatters';
import { toThaiBahtText } from '../../domain/thaiBahtText';
import type {
  BusinessDocument,
  Customer,
  DocType,
  DocumentLineItem,
  Item,
  ShopSettings,
  StorageMode,
} from '../../types/solonexos';

interface DocumentFormModalProps {
  initialDoc?: BusinessDocument | null;
  defaultDocType?: DocType;
  storageMode: StorageMode;
  existingDocIds: string[];
  customers: Customer[];
  items: Item[];
  settings: ShopSettings;
  onClose: () => void;
  onSave: (doc: BusinessDocument) => Promise<boolean>;
  onCashSale?: (doc: BusinessDocument, input: CashSaleInput) => Promise<boolean>;
}

export const DocumentFormModal: React.FC<DocumentFormModalProps> = ({
  initialDoc,
  defaultDocType = 'INV',
  storageMode,
  existingDocIds,
  customers,
  items,
  settings,
  onClose,
  onSave,
  onCashSale,
}) => {
  const isEditing = Boolean(initialDoc);
  const isRetail = settings.businessMode === 'retail';
  const defaultDate =
    storageMode === 'demo' && settings.demoAsOfDate
      ? settings.demoAsOfDate
      : getTodayYmd();

  const [docType, setDocType] = useState<DocType>(
    initialDoc?.doc_type ?? defaultDocType,
  );
  const [docId, setDocId] = useState<string>(() => {
    if (initialDoc) return initialDoc.doc_id;
    const prefix =
      defaultDocType === 'QT' ? 'QT-' : isRetail ? 'ORD-' : 'INV-';
    return generateNextId(prefix, existingDocIds);
  });
  const [date, setDate] = useState<string>(initialDoc?.date ?? defaultDate);
  const [dueDate, setDueDate] = useState<string>(
    initialDoc?.due_date ?? addDaysYmd(defaultDate, 7),
  );
  const salesCustomers = customers.filter(
    (c) =>
      (c.contact_role ?? 'customer') !== 'vendor' ||
      c.customer_id === initialDoc?.customer_id,
  );
  const selectableCustomers =
    salesCustomers.length > 0 ? salesCustomers : customers;

  const [customerId, setCustomerId] = useState<string>(
    initialDoc?.customer_id ?? selectableCustomers[0]?.customer_id ?? '',
  );
  const [whtRate, setWhtRate] = useState<number>(
    initialDoc?.wht_rate ??
      (selectableCustomers[0]?.customer_type === 'B2B'
        ? settings.defaultWhtRate
        : 0),
  );
  const [vatRate, setVatRate] = useState<number>(
    initialDoc?.vat_rate ?? (settings.vatRegistered ? 0.07 : 0),
  );
  const [gpFee, setGpFee] = useState<number>(initialDoc?.gp_fee ?? 0);
  const [shippingCost, setShippingCost] = useState<number>(
    initialDoc?.shipping_cost ?? 0,
  );
  const [adSpend, setAdSpend] = useState<number>(initialDoc?.ad_spend ?? 0);
  const [notes, setNotes] = useState<string>(initialDoc?.notes ?? '');
  const [internalNotes, setInternalNotes] = useState<string>(
    initialDoc?.internal_notes ?? '',
  );
  const [cashMethod, setCashMethod] = useState<string>('เงินสด');
  const [lines, setLines] = useState<DocumentLineItem[]>(() => {
    if (initialDoc && initialDoc.items.length > 0) return initialDoc.items;
    const first = items[0];
    if (!first) return [];
    return [
      {
        item_id: first.item_id,
        item_name: first.name,
        qty: 1,
        unit_price: first.selling_price,
        cost_price: first.cost_price,
        line_total: first.selling_price,
      },
    ];
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedCustomer = customers.find((c) => c.customer_id === customerId);
  const missingCustomerRef =
    isEditing && Boolean(customerId) && !selectedCustomer;

  const previewDoc = useMemo(() => {
    const base = {
      doc_id: docId.trim(),
      doc_type: docType,
      date,
      due_date: dueDate,
      customer_id: customerId,
      customer_name:
        selectedCustomer?.name ?? initialDoc?.customer_name ?? customerId,
      items: lines,
      vat_rate: vatRate > 0 ? vatRate : undefined,
      wht_rate: whtRate,
      gp_fee: gpFee,
      shipping_cost: shippingCost,
      ad_spend: adSpend,
      status: 'Draft' as const,
      paid_date: '',
      stock_deducted: false,
      notes: notes.trim(),
      internal_notes: internalNotes.trim() || undefined,
    };
    return recalculateDocumentTotals(
      initialDoc?.source_qt_id
        ? { ...base, source_qt_id: initialDoc.source_qt_id }
        : base,
    );
  }, [
    docId,
    docType,
    date,
    dueDate,
    customerId,
    selectedCustomer,
    initialDoc?.customer_name,
    initialDoc?.source_qt_id,
    lines,
    vatRate,
    whtRate,
    gpFee,
    shippingCost,
    adSpend,
    notes,
    internalNotes,
  ]);

  const handleDocTypeChange = (nextType: DocType) => {
    setDocType(nextType);
    if (!isEditing) {
      const prefix = nextType === 'QT' ? 'QT-' : isRetail ? 'ORD-' : 'INV-';
      setDocId(generateNextId(prefix, existingDocIds));
    }
  };

  const handleCustomerChange = (nextCustId: string) => {
    setCustomerId(nextCustId);
    const cust = customers.find((c) => c.customer_id === nextCustId);
    if (cust && !isRetail) {
      setWhtRate(cust.customer_type === 'B2B' ? settings.defaultWhtRate : 0);
    }
  };

  const handleLineItemChange = (idx: number, nextItemId: string) => {
    const found = items.find((i) => i.item_id === nextItemId);
    if (!found) return;
    setLines((prev) =>
      prev.map((line, i) =>
        i === idx
          ? {
              item_id: found.item_id,
              item_name: found.name,
              qty: line.qty,
              unit_price: found.selling_price,
              cost_price: found.cost_price,
              line_total: found.selling_price * line.qty,
            }
          : line,
      ),
    );
  };

  const handleAddLine = () => {
    const first = items[0];
    if (!first) {
      setFormError('ยังไม่มีสินค้า/บริการในระบบ กรุณาเพิ่มรายการสินค้าก่อนสร้างเอกสาร');
      return;
    }
    setLines((prev) => [
      ...prev,
      {
        item_id: first.item_id,
        item_name: first.name,
        qty: 1,
        unit_price: first.selling_price,
        cost_price: first.cost_price,
        line_total: first.selling_price,
      },
    ]);
  };

  const buildValidatedDoc = (): BusinessDocument => {
    const safeId = assertSafeDocId(previewDoc.doc_id, 'เลขที่เอกสาร');
    if (!isEditing && existingDocIds.includes(safeId)) {
      throw new Error(`เลขที่เอกสาร ${safeId} มีอยู่แล้ว กรุณาเปลี่ยนเลขใหม่`);
    }
    if (!previewDoc.customer_id) {
      throw new Error('กรุณาเลือกลูกค้าก่อนบันทึกเอกสาร');
    }
    if (previewDoc.items.length === 0 || previewDoc.gross_amount <= 0) {
      throw new Error('กรุณาเพิ่มรายการสินค้า/บริการและมียอดรวมมากกว่า 0 บาท');
    }
    return { ...previewDoc, doc_id: safeId };
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const validDoc = buildValidatedDoc();
      setSubmitting(true);
      const ok = await onSave(validDoc);
      if (ok) onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'ข้อมูลเอกสารไม่ถูกต้อง',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCashSale = async () => {
    if (!onCashSale || submitting) return;
    setFormError(null);
    try {
      const validDoc = buildValidatedDoc();
      setSubmitting(true);
      const ok = await onCashSale(validDoc, {
        date: validDoc.date || defaultDate,
        method: cashMethod,
      });
      if (ok) onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกขายสดได้',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const missingPrerequisites = customers.length === 0 || items.length === 0;

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="font-heading text-lg font-bold text-brand-navy">
            {isEditing
              ? `แก้ไขฉบับร่าง ${initialDoc?.doc_id}`
              : 'สร้างเอกสารใหม่ (Draft)'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmitForm} className="p-6 space-y-4 text-sm">
          {missingPrerequisites && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                คุณยังไม่มีข้อมูล{customers.length === 0 ? 'ลูกค้า ' : ''}
                {items.length === 0 ? 'สินค้า/บริการ' : ''} กรุณาเพิ่มข้อมูลที่เมนูด้านซ้ายก่อนสร้างเอกสาร
              </span>
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ประเภทเอกสาร
              </label>
              <select
                value={docType}
                disabled={isEditing}
                onChange={(e) => handleDocTypeChange(e.target.value as DocType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="QT">ใบเสนอราคา (QT)</option>
                <option value="INV">ใบแจ้งหนี้ / ออเดอร์ (INV)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                เลขที่เอกสาร
              </label>
              <input
                type="text"
                required
                disabled={isEditing}
                value={docId}
                onChange={(e) => setDocId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                วันที่ออกเอกสาร
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                วันครบกำหนด
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ลูกค้า / ช่องทางขาย
              </label>
              <select
                required
                value={customerId}
                onChange={(e) => handleCustomerChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                {missingCustomerRef && (
                  <option value={customerId}>
                    {customerId} — {initialDoc?.customer_name} (ถูกลบจาก CRM)
                  </option>
                )}
                {selectableCustomers.map((c) => (
                  <option key={c.customer_id} value={c.customer_id}>
                    {c.customer_id} — {c.name} ({c.customer_type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                หักภาษี ณ ที่จ่าย (WHT Rate)
              </label>
              <select
                value={String(whtRate)}
                onChange={(e) => setWhtRate(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="0">0% (ไม่มีหัก ณ ที่จ่าย)</option>
                <option value="0.01">1% (ค่าขนส่ง)</option>
                <option value="0.02">2% (ค่าโฆษณา)</option>
                <option value="0.03">3% (งานบริการ/จ้างทำของ B2B)</option>
                <option value="0.05">5% (ค่าเช่า/นักแสดง)</option>
              </select>
            </div>
            {(settings.vatRegistered || vatRate > 0) && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ภาษีมูลค่าเพิ่ม (VAT)
                </label>
                <select
                  value={String(vatRate)}
                  onChange={(e) => setVatRate(Number(e.target.value))}
                  className="w-full rounded-lg border border-sky-300 bg-sky-50/40 px-3 py-2 font-semibold text-sky-900"
                >
                  <option value="0">ไม่รวม VAT (0%)</option>
                  <option value="0.07">คิด VAT 7% (แยกนอก)</option>
                </select>
              </div>
            )}
          </div>

          {/* Line items */}
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/70">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-xs text-slate-700">
                รายการสินค้า / บริการ ({lines.length} บรรทัด)
              </span>
              <button
                type="button"
                disabled={items.length === 0}
                onClick={handleAddLine}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-navy text-white text-xs font-medium hover:bg-brand-navy-dark disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
              </button>
            </div>
            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div
                  key={`${line.item_id}-${idx}`}
                  className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200"
                >
                  <select
                    value={line.item_id}
                    onChange={(e) => handleLineItemChange(idx, e.target.value)}
                    className="col-span-12 sm:col-span-6 rounded border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    {!items.some((i) => i.item_id === line.item_id) && (
                      <option value={line.item_id}>
                        {line.item_id} — {line.item_name} (ถูกลบ)
                      </option>
                    )}
                    {items.map((it) => (
                      <option key={it.item_id} value={it.item_id}>
                        {it.item_id} — {it.name}
                        {it.item_type === 'Product'
                          ? ` (เหลือ ${it.current_stock} ${it.unit})`
                          : ''}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.qty}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, qty: Number(e.target.value) || 0 } : l,
                        ),
                      )
                    }
                    className="col-span-4 sm:col-span-2 rounded border border-slate-300 px-2 py-1.5 text-xs text-right"
                    placeholder="จำนวน"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.unit_price}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx
                            ? { ...l, unit_price: Number(e.target.value) || 0 }
                            : l,
                        ),
                      )
                    }
                    className="col-span-6 sm:col-span-3 rounded border border-slate-300 px-2 py-1.5 text-xs text-right"
                    placeholder="ราคา/หน่วย"
                  />
                  <button
                    type="button"
                    disabled={lines.length <= 1}
                    onClick={() =>
                      setLines((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-2 sm:col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 rounded disabled:opacity-30 flex justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {isRetail && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
              <div>
                <label className="block text-xs font-semibold text-amber-900 mb-1">
                  ค่า GP แพลตฟอร์ม (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={gpFee}
                  onChange={(e) => setGpFee(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-amber-900 mb-1">
                  ค่าจัดส่งสินค้า (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={shippingCost}
                  onChange={(e) =>
                    setShippingCost(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-amber-900 mb-1">
                  ค่าโฆษณารายออเดอร์ (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={adSpend}
                  onChange={(e) =>
                    setAdSpend(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                หมายเหตุถึงลูกค้า (แสดงบน PDF)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="เงื่อนไขการชำระเงินหรือบันทึกสำหรับลูกค้า"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-amber-800 mb-1">
                <Lock className="w-3.5 h-3.5" /> โน้ตภายในบริษัท (ไม่แสดงบน PDF)
              </label>
              <input
                type="text"
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="บันทึกกันลืมภายในทีม เช่น แหล่งลูกค้า / ต้นทุนแฝง"
                className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-slate-800"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <div>
                ตัวอักษร:{' '}
                {toThaiBahtText(previewDoc.grand_total ?? previewDoc.gross_amount)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {docType === 'INV' && onCashSale
                  ? 'เลือก "บันทึกฉบับร่าง" หรือกด "ขายสด" เพื่อ Submit ตัดสต็อก และรับเงินทันทีในคลิกเดียว'
                  : 'เอกสารใหม่จะบันทึกเป็น Draft (ยังไม่นับรายได้และยังไม่ตัดสต็อกจนกว่าจะกด Submit)'}
              </div>
            </div>
            <div className="text-right space-y-0.5">
              <div className="text-xs text-slate-600">
                มูลค่าก่อน VAT: ฿{formatThb(previewDoc.gross_amount)}
                {(previewDoc.vat_amount ?? 0) > 0 && (
                  <>
                    {' '}
                    · +VAT 7%: ฿{formatThb(previewDoc.vat_amount ?? 0)} · รวม ฿
                    {formatThb(previewDoc.grand_total ?? previewDoc.gross_amount)}
                  </>
                )}{' '}
                · WHT (จากฐานก่อน VAT): -฿{formatThb(previewDoc.wht_amount)}
              </div>
              <div className="font-heading text-lg font-bold text-brand-navy">
                ยอดสุทธิที่ต้องชำระ: ฿{formatThb(previewDoc.net_receivable)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting || missingPrerequisites || previewDoc.items.length === 0}
              className={`px-4 py-2 rounded-lg font-semibold disabled:opacity-50 ${
                docType === 'INV' && onCashSale
                  ? 'border border-brand-navy text-brand-navy hover:bg-slate-50'
                  : 'bg-brand-emerald text-white hover:bg-emerald-700'
              }`}
            >
              {submitting ? 'กำลังบันทึก...' : 'บันทึกฉบับร่าง (Draft)'}
            </button>
            {docType === 'INV' && onCashSale && (
              <div className="flex flex-wrap items-center gap-2 pl-2 border-l border-slate-200">
                <select
                  aria-label="ช่องทางรับเงินขายสด"
                  disabled={submitting}
                  value={cashMethod}
                  onChange={(e) => setCashMethod(e.target.value)}
                  className="rounded-lg border border-emerald-300 bg-emerald-50/50 px-2.5 py-2 text-xs font-semibold text-emerald-950"
                >
                  <option value="เงินสด">เงินสด</option>
                  <option value="โอนบัญชี / PromptPay">โอนบัญชี / PromptPay</option>
                  <option value="เช็ค / บัตรเครดิต">เช็ค / บัตรเครดิต</option>
                </select>
                <button
                  type="button"
                  disabled={submitting || missingPrerequisites || previewDoc.items.length === 0}
                  onClick={() => void handleCashSale()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-emerald text-white font-semibold hover:bg-emerald-700 shadow-sm disabled:opacity-50"
                >
                  <Zap className="w-4 h-4" />
                  {submitting ? 'กำลังบันทึก...' : 'ขายสด (Submit & รับเงินทันที)'}
                </button>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
