import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import {
  getTodayYmd,
  isSyntheticSummaryExpense,
  round2,
} from '../domain/calculations';
import { generateNextId, stripUndefined } from '../domain/documentLifecycle';
import { formatThaiDate, formatThb } from '../domain/formatters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { StatusBadge } from '../components/common/StatusBadge';
import type { LedgerEntry, LedgerType } from '../types/solonexos';

const EXPENSE_CATEGORIES = [
  'ซอฟต์แวร์และ AI Tools',
  'ค่าจ้างฟรีแลนซ์เสริม',
  'ค่าโฆษณาออนไลน์',
  'ค่าสถานที่และสาธารณูปโภค',
  'บรรจุภัณฑ์และวัสดุแพ็ก',
  'ค่าขนส่งเข้าคลัง',
  'ค่าเดินทางพบลูกค้า',
  'ค่าวิชาชีพบัญชี',
  'ค่าใช้จ่ายอื่นๆ',
];

export const LedgerPage: React.FC = () => {
  const { dataset, storageMode, addLedgerEntry, deleteLedgerEntry } =
    useSoloNex();
  const [filterType, setFilterType] = useState<'ALL' | LedgerType>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<LedgerEntry | null>(null);

  const defaultDate =
    storageMode === 'demo' && dataset.settings.demoAsOfDate
      ? dataset.settings.demoAsOfDate
      : getTodayYmd();

  const [entryDate, setEntryDate] = useState(defaultDate);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [note, setNote] = useState('');
  const [hasInputVat, setHasInputVat] = useState(false);
  const [inputVatAmount, setInputVatAmount] = useState<number>(0);
  const [taxInvoiceNo, setTaxInvoiceNo] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorTaxId, setVendorTaxId] = useState('');

  const recognizedDocIds = new Set(
    dataset.documents
      .filter(
        (d) =>
          d.doc_type === 'INV' &&
          (d.status === 'Submitted' ||
            d.status === 'Partial' ||
            d.status === 'Paid'),
      )
      .map((d) => d.doc_id),
  );

  const sortedLedger = [...dataset.ledger].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || b.entry_id.localeCompare(a.entry_id),
  );

  const filtered = sortedLedger.filter((e) => {
    const isCreditNote = e.doc_ref.startsWith('CN-');
    if (!isCreditNote && isSyntheticSummaryExpense(e, recognizedDocIds)) {
      return false;
    }
    return filterType === 'ALL' || e.type === filterType;
  });

  const totalIncome = dataset.ledger
    .filter((e) => e.type === 'INCOME')
    .reduce((s, e) => s + e.amount, 0);
  const totalWht = dataset.ledger
    .filter((e) => e.type === 'INCOME')
    .reduce((s, e) => s + (e.wht_amount || 0), 0);
  const totalExpense = dataset.ledger
    .filter(
      (e) =>
        e.type === 'EXPENSE' &&
        !isSyntheticSummaryExpense(e, recognizedDocIds),
    )
    .reduce((s, e) => s + e.amount, 0);

  const handleOpenAdd = () => {
    setEntryDate(defaultDate);
    setShowAdd(true);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const nextId = generateNextId(
        'LED-EXP-',
        dataset.ledger.map((l) => l.entry_id),
      );
      const cleanAmount = Math.max(0.01, Number(amount) || 0);
      const entry: LedgerEntry = stripUndefined({
        entry_id: nextId,
        date: entryDate,
        type: 'EXPENSE',
        category,
        doc_ref: taxInvoiceNo.trim() || nextId,
        customer_id: '',
        description: description.trim() || category,
        amount: cleanAmount,
        wht_amount: 0,
        status: 'Paid',
        note: note.trim() || 'บันทึกรายจ่ายดำเนินงาน',
        vat_amount:
          hasInputVat && inputVatAmount > 0 ? round2(inputVatAmount) : undefined,
        tax_invoice_no: hasInputVat
          ? taxInvoiceNo.trim() || undefined
          : undefined,
        vendor_name: hasInputVat ? vendorName.trim() || undefined : undefined,
        vendor_tax_id: hasInputVat
          ? vendorTaxId.trim() || undefined
          : undefined,
      });
      const ok = await addLedgerEntry(entry);
      if (ok) {
        setDescription('');
        setAmount(0);
        setNote('');
        setHasInputVat(false);
        setInputVatAmount(0);
        setTaxInvoiceNo('');
        setVendorName('');
        setVendorTaxId('');
        setShowAdd(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-slate-900">
            สมุดบัญชีรายรับ-รายจ่าย และภาษีถูกหัก ณ ที่จ่าย (Ledger)
          </h2>
          <p className="text-xs text-slate-500">
            รายรับจะลงบัญชีอัตโนมัติเมื่อ Submit ใบแจ้งหนี้ · บันทึกค่าใช้จ่ายดำเนินงาน (OpEx) ได้ที่นี่
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy text-white text-xs font-semibold hover:bg-brand-navy-dark shadow-sm"
        >
          <Plus className="w-4 h-4" /> บันทึกรายจ่าย (OpEx)
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <div className="text-xs text-slate-500">รวมรายรับในสมุดบัญชี (INCOME)</div>
          <div className="font-heading text-lg font-bold text-brand-emerald mt-1">
            +฿{formatThb(totalIncome)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <div className="text-xs text-slate-500">รวมค่าใช้จ่ายดำเนินงาน (OpEx)</div>
          <div className="font-heading text-lg font-bold text-rose-600 mt-1">
            -฿{formatThb(totalExpense)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <div className="text-xs text-slate-500">ภาษีถูกหัก ณ ที่จ่ายสะสม (WHT)</div>
          <div className="font-heading text-lg font-bold text-amber-700 mt-1">
            ฿{formatThb(totalWht)}
          </div>
        </div>
      </div>

      {/* Filter */}
      <div className="flex gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm text-xs">
        {[
          { id: 'ALL', label: 'ทั้งหมด' },
          { id: 'INCOME', label: 'เฉพาะรายรับ (INCOME)' },
          { id: 'EXPENSE', label: 'เฉพาะรายจ่าย (EXPENSE)' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilterType(f.id as 'ALL' | LedgerType)}
            className={`px-3 py-1.5 rounded-lg font-semibold ${
              filterType === f.id
                ? 'bg-brand-navy text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="p-3 text-left">รหัส</th>
              <th className="p-3 text-left">วันที่</th>
              <th className="p-3 text-center">ประเภท</th>
              <th className="p-3 text-left">หมวดหมู่ / อ้างอิง</th>
              <th className="p-3 text-left">รายละเอียด</th>
              <th className="p-3 text-right">จำนวนเงิน</th>
              <th className="p-3 text-right">WHT</th>
              <th className="p-3 text-center">สถานะ</th>
              <th className="p-3 text-right">ลบ</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((entry) => (
              <tr key={entry.entry_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                <td className="p-3 font-mono text-slate-700 whitespace-nowrap">
                  {entry.entry_id}
                </td>
                <td className="p-3 whitespace-nowrap">{formatThaiDate(entry.date)}</td>
                <td className="p-3 text-center">
                  {entry.doc_ref.startsWith('CN-') ? (
                    <span className="px-2 py-0.5 rounded-full font-bold text-[11px] bg-purple-100 text-purple-800">
                      ใบลดหนี้ CN
                    </span>
                  ) : (
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                        entry.type === 'INCOME'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {entry.type}
                    </span>
                  )}
                </td>
                <td className="p-3">
                  <div className="font-semibold text-slate-800">{entry.category}</div>
                  {entry.doc_ref && (
                    <div className="text-[11px] font-mono text-slate-400">
                      Ref: {entry.doc_ref}
                    </div>
                  )}
                </td>
                <td className="p-3 text-slate-700 max-w-sm">
                  <div>{entry.description}</div>
                  {entry.note && (
                    <div className="text-[11px] text-slate-400">{entry.note}</div>
                  )}
                  {(entry.vat_amount ?? 0) > 0 && (
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-semibold">
                      VAT ซื้อ ฿{formatThb(entry.vat_amount ?? 0)}
                      {entry.tax_invoice_no ? ` · ${entry.tax_invoice_no}` : ''}
                    </span>
                  )}
                </td>
                <td
                  className={`p-3 text-right font-bold whitespace-nowrap ${
                    entry.type === 'INCOME' ? 'text-brand-emerald' : 'text-rose-600'
                  }`}
                >
                  {entry.type === 'INCOME' ? '+' : '-'}฿{formatThb(entry.amount)}
                </td>
                <td className="p-3 text-right text-amber-700 whitespace-nowrap">
                  {entry.wht_amount > 0 ? `฿${formatThb(entry.wht_amount)}` : '-'}
                </td>
                <td className="p-3 text-center">
                  <StatusBadge status={entry.status} />
                </td>
                <td className="p-3 text-right">
                  {entry.type === 'EXPENSE' && !entry.doc_ref.startsWith('CN-') ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(entry)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                      title="ลบรายจ่าย"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-300">Auto</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading font-bold text-base text-brand-navy">
                บันทึกรายจ่ายดำเนินงาน (OpEx)
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowAdd(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddExpense} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    วันที่จ่ายเงิน
                  </label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    จำนวนเงิน (บาท)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount || ''}
                    onChange={(e) => {
                      const nextAmt = Math.max(0, Number(e.target.value) || 0);
                      setAmount(nextAmt);
                      if (hasInputVat) {
                        setInputVatAmount(round2(nextAmt * 0.07));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  หมวดหมู่ค่าใช้จ่าย
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  รายละเอียด
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="เช่น ค่าเช่าเครื่องมือ AI / ค่ากล่องพัสดุ"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  หมายเหตุเพิ่มเติม
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 space-y-2">
                <label className="inline-flex items-center gap-2 font-semibold text-sky-900">
                  <input
                    type="checkbox"
                    checked={hasInputVat}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setHasInputVat(checked);
                      if (checked) {
                        setInputVatAmount(round2(amount * 0.07));
                      }
                    }}
                    className="rounded border-sky-300"
                  />
                  มีใบกำกับภาษีซื้อ (Input VAT 7% — สำหรับรายงาน ภ.พ.30)
                </label>

                {hasInputVat && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        ยอดภาษีซื้อ 7% (บาท)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={inputVatAmount || ''}
                        onChange={(e) =>
                          setInputVatAmount(
                            Math.max(0, Number(e.target.value) || 0),
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        เลขที่ใบกำกับภาษีผู้ขาย
                      </label>
                      <input
                        type="text"
                        placeholder="เช่น TIV-2027-001"
                        value={taxInvoiceNo}
                        onChange={(e) => setTaxInvoiceNo(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        ชื่อผู้ขาย / ร้านค้า
                      </label>
                      <input
                        type="text"
                        placeholder="ชื่อบริษัทผู้ขาย"
                        value={vendorName}
                        onChange={(e) => setVendorName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Tax ID ผู้ขาย 13 หลัก
                      </label>
                      <input
                        type="text"
                        placeholder="01055..."
                        value={vendorTaxId}
                        onChange={(e) => setVendorTaxId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-brand-navy text-white font-semibold disabled:opacity-50"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกรายจ่าย'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete !== null}
        title="ยืนยันลบรายการจ่าย"
        message={
          confirmDelete
            ? `ต้องการลบรายการ ${confirmDelete.entry_id} ("${confirmDelete.description}") ยอด ฿${formatThb(confirmDelete.amount)} ออกจากสมุดบัญชีใช่หรือไม่?`
            : ''
        }
        confirmLabel="ลบรายการ"
        variant="danger"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await deleteLedgerEntry(confirmDelete.entry_id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
};
