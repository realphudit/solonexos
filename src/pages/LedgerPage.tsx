import React, { useState } from 'react';
import { Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import {
  getTodayYmd,
  isSyntheticSummaryExpense,
  round2,
} from '../domain/calculations';
import { generateNextId, stripUndefined } from '../domain/documentLifecycle';
import { formatThaiDate, formatThb } from '../domain/formatters';
import { filterLedgerEntries } from '../domain/searchFilters';
import {
  generateNextWhtCertNo,
  WHT_OUTBOUND_INCOME_TYPES,
} from '../domain/thaiTaxReports';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { StatusBadge } from '../components/common/StatusBadge';
import { Wht50TawiPreviewModal } from '../components/tax/Print50TawiView';
import type { LedgerEntry, LedgerType, WhtFormType } from '../types/solonexos';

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
  const {
    dataset,
    storageMode,
    addLedgerEntry,
    deleteLedgerEntry,
    saveSettings,
    triggerPrintWht,
  } = useSoloNex();
  const [filterType, setFilterType] = useState<'ALL' | LedgerType>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<LedgerEntry | null>(null);
  const [previewWhtEntry, setPreviewWhtEntry] = useState<LedgerEntry | null>(
    null,
  );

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
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorTaxId, setVendorTaxId] = useState('');
  const [vendorAddress, setVendorAddress] = useState('');
  const [hasOutboundWht, setHasOutboundWht] = useState(false);
  const [whtFormType, setWhtFormType] = useState<WhtFormType>('PND3');
  const [whtIncomeType, setWhtIncomeType] = useState<string>(
    WHT_OUTBOUND_INCOME_TYPES[0].label,
  );
  const [whtRate, setWhtRate] = useState<number>(0.03);
  const [whtAmount, setWhtAmount] = useState<number>(0);
  const [whtCertNo, setWhtCertNo] = useState('');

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

  const visibleLedger = sortedLedger.filter((e) => {
    const isCreditNote = e.doc_ref.startsWith('CN-');
    if (!isCreditNote && isSyntheticSummaryExpense(e, recognizedDocIds)) {
      return false;
    }
    return true;
  });

  const filtered = filterLedgerEntries(visibleLedger, {
    type: filterType,
    searchQuery,
    dateFrom,
    dateTo,
  });

  const hasActiveSearchOrDate = Boolean(
    searchQuery.trim() || dateFrom || dateTo,
  );
  const filteredIncomeSubtotal = filtered
    .filter((e) => e.type === 'INCOME')
    .reduce((s, e) => s + e.amount, 0);
  const filteredExpenseSubtotal = filtered
    .filter((e) => e.type === 'EXPENSE')
    .reduce((s, e) => s + e.amount, 0);

  const totalIncome = dataset.ledger
    .filter((e) => e.type === 'INCOME')
    .reduce((s, e) => s + e.amount, 0);
  const totalWht = dataset.ledger
    .filter((e) => e.type === 'INCOME')
    .reduce((s, e) => s + (e.wht_amount || 0), 0);
  const totalWhtPayable = dataset.ledger
    .filter(
      (e) =>
        e.type === 'EXPENSE' &&
        !isSyntheticSummaryExpense(e, recognizedDocIds),
    )
    .reduce((s, e) => s + (e.wht_amount || 0), 0);
  const totalExpense = dataset.ledger
    .filter(
      (e) =>
        e.type === 'EXPENSE' &&
        !isSyntheticSummaryExpense(e, recognizedDocIds),
    )
    .reduce((s, e) => s + e.amount, 0);

  const existingCertNos = dataset.ledger
    .map((e) => e.wht_cert_no ?? '')
    .filter(Boolean);

  const resetAddForm = () => {
    setDescription('');
    setAmount(0);
    setNote('');
    setHasInputVat(false);
    setInputVatAmount(0);
    setTaxInvoiceNo('');
    setSelectedVendorId('');
    setVendorName('');
    setVendorTaxId('');
    setVendorAddress('');
    setHasOutboundWht(false);
    setWhtFormType('PND3');
    setWhtIncomeType(WHT_OUTBOUND_INCOME_TYPES[0].label);
    setWhtRate(0.03);
    setWhtAmount(0);
    setWhtCertNo('');
  };

  const vendorContacts = dataset.customers.filter(
    (c) => c.contact_role === 'vendor' || c.contact_role === 'both',
  );
  const otherContacts = dataset.customers.filter(
    (c) => c.contact_role !== 'vendor' && c.contact_role !== 'both',
  );

  const handlePickVendorContact = (contactId: string) => {
    setSelectedVendorId(contactId);
    const contact = dataset.customers.find((c) => c.customer_id === contactId);
    if (!contact) return;
    setVendorName(contact.name);
    setVendorTaxId(contact.tax_id || '');
    setVendorAddress(contact.address?.trim() || contact.province || '');
    const taxDigits = (contact.tax_id ?? '').replace(/\D/g, '');
    setWhtFormType(
      contact.customer_type === 'B2B' || taxDigits.startsWith('0')
        ? 'PND53'
        : 'PND3',
    );
  };

  const handleOpenAdd = () => {
    setEntryDate(defaultDate);
    setShowAdd(true);
  };

  const handleEnableOutboundWhtAndCheck = async () => {
    const ok = await saveSettings({
      ...dataset.settings,
      enableOutboundWht: true,
    });
    if (ok) {
      setHasOutboundWht(true);
      setWhtAmount(round2(amount * whtRate));
      if (!whtCertNo.trim()) {
        setWhtCertNo(generateNextWhtCertNo(entryDate, existingCertNos));
      }
    }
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
      const cleanWht =
        hasOutboundWht && whtAmount > 0 ? round2(whtAmount) : 0;
      const includeVendor = hasInputVat || cleanWht > 0;
      const resolvedCertNo =
        cleanWht > 0
          ? whtCertNo.trim() ||
            generateNextWhtCertNo(entryDate, existingCertNos)
          : undefined;
      const entry: LedgerEntry = stripUndefined({
        entry_id: nextId,
        date: entryDate,
        type: 'EXPENSE',
        category,
        doc_ref: taxInvoiceNo.trim() || resolvedCertNo || nextId,
        customer_id: '',
        description: description.trim() || category,
        amount: cleanAmount,
        wht_amount: cleanWht,
        status: 'Paid',
        note: note.trim() || 'บันทึกรายจ่ายดำเนินงาน',
        vat_amount:
          hasInputVat && inputVatAmount > 0 ? round2(inputVatAmount) : undefined,
        tax_invoice_no: hasInputVat
          ? taxInvoiceNo.trim() || undefined
          : undefined,
        vendor_name: includeVendor ? vendorName.trim() || undefined : undefined,
        vendor_tax_id: includeVendor
          ? vendorTaxId.trim() || undefined
          : undefined,
        vendor_address:
          cleanWht > 0 ? vendorAddress.trim() || undefined : undefined,
        wht_rate: cleanWht > 0 ? whtRate : undefined,
        wht_form_type: cleanWht > 0 ? whtFormType : undefined,
        wht_income_type: cleanWht > 0 ? whtIncomeType : undefined,
        wht_cert_no: resolvedCertNo,
      });
      const ok = await addLedgerEntry(entry);
      if (ok) {
        resetAddForm();
        setShowAdd(false);
        if (cleanWht > 0) {
          setPreviewWhtEntry(entry);
        }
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
          <div className="text-xs text-slate-500">ภาษีถูกหัก ณ ที่จ่ายสะสม (WHT ขารับ)</div>
          <div className="font-heading text-lg font-bold text-amber-700 mt-1">
            ฿{formatThb(totalWht)}
          </div>
          {(totalWhtPayable > 0 || dataset.settings.enableOutboundWht) && (
            <div className="text-[11px] text-slate-500 mt-0.5">
              หักนำส่งขาจ่าย 50 ทวิ (ภ.ง.ด.3/53):{' '}
              <strong className="text-brand-navy">
                ฿{formatThb(totalWhtPayable)}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm text-xs space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL', label: `ทั้งหมด (${visibleLedger.length})` },
            {
              id: 'INCOME',
              label: `เฉพาะรายรับ (${visibleLedger.filter((e) => e.type === 'INCOME').length})`,
            },
            {
              id: 'EXPENSE',
              label: `เฉพาะรายจ่าย (${visibleLedger.filter((e) => e.type === 'EXPENSE').length})`,
            },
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
          <span className="ml-auto text-[11px] font-semibold text-slate-500">
            แสดง {filtered.length} / {visibleLedger.length} รายการ
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัส, หมวดหมู่, รายละเอียด, เลขใบกำกับ, ผู้ขาย, เลข 50 ทวิ..."
              className="w-full rounded-lg border border-slate-300 pl-8 pr-8 py-1.5"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="ล้างคำค้นหา"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">วันที่:</span>
            <input
              type="date"
              aria-label="วันที่เริ่มต้น"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <span className="text-slate-400">-</span>
            <input
              type="date"
              aria-label="วันที่สิ้นสุด"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          {(hasActiveSearchOrDate || filterType !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setFilterType('ALL');
                setSearchQuery('');
                setDateFrom('');
                setDateTo('');
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 font-semibold"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>

        {hasActiveSearchOrDate && (
          <div className="text-[11px] text-slate-600 flex flex-wrap gap-4 pt-1 border-t border-slate-100">
            <span>
              ยอดรวมตามตัวกรอง — รายรับ:{' '}
              <strong className="text-brand-emerald">
                +฿{formatThb(filteredIncomeSubtotal)}
              </strong>
            </span>
            <span>
              รายจ่าย:{' '}
              <strong className="text-rose-600">
                -฿{formatThb(filteredExpenseSubtotal)}
              </strong>
            </span>
          </div>
        )}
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
              <th className="p-3 text-right">จัดการ / 50 ทวิ</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400">
                  ไม่พบรายการบัญชีที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              filtered.map((entry) => (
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
                    <span className="inline-block mt-1 mr-1 px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-semibold">
                      VAT ซื้อ ฿{formatThb(entry.vat_amount ?? 0)}
                      {entry.tax_invoice_no ? ` · ${entry.tax_invoice_no}` : ''}
                    </span>
                  )}
                  {entry.type === 'EXPENSE' && entry.wht_amount > 0 && (
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold">
                      ออก 50 ทวิ ·{' '}
                      {entry.wht_form_type === 'PND53' ? 'ภ.ง.ด.53' : 'ภ.ง.ด.3'}
                      {entry.wht_cert_no ? ` · ${entry.wht_cert_no}` : ''}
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
                <td className="p-3 text-right whitespace-nowrap">
                  {entry.type === 'EXPENSE' && !entry.doc_ref.startsWith('CN-') ? (
                    <div className="inline-flex items-center justify-end gap-1">
                      {entry.wht_amount > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewWhtEntry(entry)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold hover:bg-amber-100"
                          title="ดู / พิมพ์ หนังสือรับรอง 50 ทวิ (A4)"
                        >
                          <Printer className="w-3 h-3" /> 50 ทวิ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(entry)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        title="ลบรายจ่าย"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-300">Auto</span>
                  )}
                </td>
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6">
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
                      if (hasOutboundWht) {
                        setWhtAmount(round2(nextAmt * whtRate));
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
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-600 mb-1">
                        เลือกผู้ขายจากสมุดผู้ติดต่อ (Auto-fill)
                      </label>
                      <select
                        value={selectedVendorId}
                        onChange={(e) => handlePickVendorContact(e.target.value)}
                        className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800"
                      >
                        <option value="">-- พิมพ์เอง หรือเลือกผู้ติดต่อด้านล่าง --</option>
                        {vendorContacts.length > 0 && (
                          <optgroup label="ผู้จำหน่าย / Outsource">
                            {vendorContacts.map((c) => (
                              <option key={c.customer_id} value={c.customer_id}>
                                {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {otherContacts.length > 0 && (
                          <optgroup label="ผู้ติดต่ออื่นๆ">
                            {otherContacts.map((c) => (
                              <option key={c.customer_id} value={c.customer_id}>
                                {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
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

              {!dataset.settings.enableOutboundWht ? (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-600">
                    จ้าง Outsource และต้องการหัก ณ ที่จ่าย / ออกใบ 50 ทวิ (ภ.ง.ด.3/53)?
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleEnableOutboundWhtAndCheck()}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-semibold text-[11px] hover:bg-amber-200 shrink-0"
                  >
                    เปิดใช้งานออก 50 ทวิ
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-amber-900">
                    <input
                      type="checkbox"
                      checked={hasOutboundWht}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setHasOutboundWht(checked);
                        if (checked) {
                          setWhtAmount(round2(amount * whtRate));
                          if (!whtCertNo.trim()) {
                            setWhtCertNo(
                              generateNextWhtCertNo(entryDate, existingCertNos),
                            );
                          }
                        }
                      }}
                      className="rounded border-amber-300"
                    />
                    หักภาษี ณ ที่จ่าย &amp; ออกใบ 50 ทวิ (ขาจ่าย — จ้าง Outsource)
                  </label>

                  {hasOutboundWht && (
                    <div className="space-y-2 pt-1">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">
                          เลือกผู้รับจ้าง / Outsource จากสมุดผู้ติดต่อ (Auto-fill ชื่อ, Tax ID, ที่อยู่, ภ.ง.ด.)
                        </label>
                        <select
                          value={selectedVendorId}
                          onChange={(e) => handlePickVendorContact(e.target.value)}
                          className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800"
                        >
                          <option value="">-- พิมพ์เอง หรือเลือกผู้ติดต่อด้านล่าง --</option>
                          {vendorContacts.length > 0 && (
                            <optgroup label="ผู้จำหน่าย / Outsource">
                              {vendorContacts.map((c) => (
                                <option key={c.customer_id} value={c.customer_id}>
                                  {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {otherContacts.length > 0 && (
                            <optgroup label="ผู้ติดต่ออื่นๆ">
                              {otherContacts.map((c) => (
                                <option key={c.customer_id} value={c.customer_id}>
                                  {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            ประเภทผู้รับจ้าง (แบบยื่น)
                          </label>
                          <select
                            value={whtFormType}
                            onChange={(e) =>
                              setWhtFormType(e.target.value as WhtFormType)
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                          >
                            <option value="PND3">
                              ภ.ง.ด.3 (บุคคลธรรมดา / ฟรีแลนซ์)
                            </option>
                            <option value="PND53">
                              ภ.ง.ด.53 (นิติบุคคล / บจก. / หจก.)
                            </option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            ประเภทเงินได้ (ม.40)
                          </label>
                          <select
                            value={whtIncomeType}
                            onChange={(e) => {
                              const nextType = e.target.value;
                              setWhtIncomeType(nextType);
                              const matched = WHT_OUTBOUND_INCOME_TYPES.find(
                                (item) => item.label === nextType,
                              );
                              if (matched) {
                                setWhtRate(matched.defaultRate);
                                setWhtAmount(round2(amount * matched.defaultRate));
                              }
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                          >
                            {WHT_OUTBOUND_INCOME_TYPES.map((item) => (
                              <option key={item.label} value={item.label}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            อัตราหัก ณ ที่จ่าย
                          </label>
                          <select
                            value={String(whtRate)}
                            onChange={(e) => {
                              const nextRate = Number(e.target.value) || 0;
                              setWhtRate(nextRate);
                              setWhtAmount(round2(amount * nextRate));
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                          >
                            <option value="0.03">3% (ค่าจ้างทำของ / บริการ)</option>
                            <option value="0.05">5% (ค่าเช่า / นักแสดง)</option>
                            <option value="0.02">2% (ค่าโฆษณา)</option>
                            <option value="0.01">1% (ค่าขนส่ง)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            ยอดภาษีที่หัก (บาท)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={whtAmount || ''}
                            onChange={(e) =>
                              setWhtAmount(
                                Math.max(0, Number(e.target.value) || 0),
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-amber-900"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            ชื่อผู้รับจ้าง / Outsource
                          </label>
                          <input
                            type="text"
                            required={hasOutboundWht}
                            placeholder="ชื่อ-สกุล หรือ ชื่อบริษัทผู้รับจ้าง"
                            value={vendorName}
                            onChange={(e) => setVendorName(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            เลขบัตร ปชช. / Tax ID 13 หลัก
                          </label>
                          <input
                            type="text"
                            placeholder="13 หลัก"
                            value={vendorTaxId}
                            onChange={(e) => setVendorTaxId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            ที่อยู่ผู้รับเงิน (แสดงบน 50 ทวิ)
                          </label>
                          <input
                            type="text"
                            placeholder="ที่อยู่ตามบัตร ปชช. / ทะเบียนนิติบุคคล"
                            value={vendorAddress}
                            onChange={(e) => setVendorAddress(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            เลขที่ใบรับรอง 50 ทวิ
                          </label>
                          <input
                            type="text"
                            placeholder="50TW-202701-001"
                            value={whtCertNo}
                            onChange={(e) => setWhtCertNo(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                          />
                        </div>
                      </div>
                      <div className="p-2 rounded bg-white border border-amber-200 flex flex-wrap justify-between gap-2 text-[11px]">
                        <span className="text-slate-600">
                          ฐาน ฿{formatThb(amount)}
                          {hasInputVat && inputVatAmount > 0
                            ? ` + VAT ฿${formatThb(inputVatAmount)}`
                            : ''}{' '}
                          - WHT ฿{formatThb(whtAmount)}
                        </span>
                        <span className="font-bold text-emerald-800">
                          ยอดโอนสุทธิให้ผู้รับจ้าง: ฿
                          {formatThb(
                            Math.max(
                              0,
                              amount +
                                (hasInputVat ? inputVatAmount : 0) -
                                whtAmount,
                            ),
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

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

      <Wht50TawiPreviewModal
        open={previewWhtEntry !== null}
        entry={previewWhtEntry}
        settings={dataset.settings}
        onPrint={(entry) => triggerPrintWht(entry)}
        onClose={() => setPreviewWhtEntry(null)}
      />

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
