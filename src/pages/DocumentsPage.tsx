import React, { useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  FileMinus2,
  FilePlus2,
  Lock,
  Pencil,
  Printer,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import {
  getDocumentPaymentProgress,
  getTodayYmd,
  round2,
} from '../domain/calculations';
import { formatThaiDate, formatThb } from '../domain/formatters';
import { filterDocuments } from '../domain/searchFilters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { StatusBadge } from '../components/common/StatusBadge';
import { DocumentFormModal } from '../components/documents/DocumentFormModal';
import type { BusinessDocument, DocType } from '../types/solonexos';

type PendingAction =
  | { type: 'submit'; doc: BusinessDocument }
  | { type: 'cashSale'; doc: BusinessDocument }
  | { type: 'cancel'; doc: BusinessDocument }
  | { type: 'deleteDraft'; doc: BusinessDocument }
  | null;

export const DocumentsPage: React.FC = () => {
  const {
    dataset,
    storageMode,
    mutating,
    saveDraftDocument,
    deleteDraftDocument,
    submitDocument,
    cashSaleDocument,
    recordPayment,
    issueCreditNote,
    cancelDocument,
    convertQtToInv,
    triggerPrint,
  } = useSoloNex();

  const [filterTab, setFilterTab] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [defaultDocType, setDefaultDocType] = useState<DocType>('INV');
  const [editingDoc, setEditingDoc] = useState<BusinessDocument | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Payment Modal (Supports Partial/Deposit or Full 100%)
  const [paymentModalDoc, setPaymentModalDoc] =
    useState<BusinessDocument | null>(null);
  const [payAmountGross, setPayAmountGross] = useState<number>(0);
  const [payDate, setPayDate] = useState<string>('');
  const [payMethod, setPayMethod] = useState<string>('โอนบัญชี / PromptPay');
  const [payNote, setPayNote] = useState<string>('');

  // Credit Note Modal
  const [cnModalDoc, setCnModalDoc] = useState<BusinessDocument | null>(null);
  const [cnAmountGross, setCnAmountGross] = useState<number>(0);
  const [cnDate, setCnDate] = useState<string>('');
  const [cnReason, setCnReason] = useState<string>('ส่วนลดหลังขาย / คืนสินค้า');
  const [cnRestock, setCnRestock] = useState<boolean>(false);

  const effectiveToday =
    storageMode === 'demo' && dataset.settings.demoAsOfDate
      ? dataset.settings.demoAsOfDate
      : getTodayYmd();

  const sortedDocuments = [...dataset.documents].sort(
    (a, b) => b.date.localeCompare(a.date) || b.doc_id.localeCompare(a.doc_id),
  );

  const filtered = filterDocuments(sortedDocuments, {
    tab: filterTab,
    searchQuery,
    dateFrom,
    dateTo,
  });
  const hasActiveSearchOrDate = Boolean(
    searchQuery.trim() || dateFrom || dateTo,
  );

  const openCreateModal = (type: DocType) => {
    setEditingDoc(null);
    setDefaultDocType(type);
    setModalOpen(true);
  };

  const openPaymentModal = (doc: BusinessDocument) => {
    const prog = getDocumentPaymentProgress(doc);
    setPaymentModalDoc(doc);
    setPayAmountGross(prog.remainingGross);
    setPayDate(effectiveToday);
    setPayMethod('โอนบัญชี / PromptPay');
    setPayNote('');
  };

  const openCreditNoteModal = (doc: BusinessDocument) => {
    setCnModalDoc(doc);
    setCnAmountGross(doc.gross_amount);
    setCnDate(effectiveToday);
    setCnReason('คืนสินค้า / ปรับลดยอดหลังการขาย');
    setCnRestock(Boolean(doc.stock_deducted));
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalDoc || actionBusy) return;
    setActionBusy(true);
    try {
      const ok = await recordPayment(paymentModalDoc.doc_id, {
        amountGross: payAmountGross,
        date: payDate || effectiveToday,
        method: payMethod,
        note: payNote,
      });
      if (ok) setPaymentModalDoc(null);
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmCreditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cnModalDoc || actionBusy) return;
    setActionBusy(true);
    try {
      const ok = await issueCreditNote(cnModalDoc.doc_id, {
        date: cnDate || effectiveToday,
        amountGross: cnAmountGross,
        reason: cnReason,
        restockItems: cnRestock,
      });
      if (ok) setCnModalDoc(null);
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmPending = async () => {
    if (!pendingAction || actionBusy) return;
    setActionBusy(true);
    try {
      if (pendingAction.type === 'submit') {
        await submitDocument(pendingAction.doc.doc_id);
      } else if (pendingAction.type === 'cashSale') {
        await cashSaleDocument(pendingAction.doc, {
          date: effectiveToday,
          method: 'เงินสด / โอนบัญชี',
        });
      } else if (pendingAction.type === 'cancel') {
        await cancelDocument(pendingAction.doc.doc_id);
      } else if (pendingAction.type === 'deleteDraft') {
        await deleteDraftDocument(pendingAction.doc.doc_id);
      }
      setPendingAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const dialogConfig = (() => {
    if (!pendingAction) return null;
    const doc = pendingAction.doc;
    if (pendingAction.type === 'submit') {
      return {
        title: `ยืนยัน Submit เอกสาร ${doc.doc_id}`,
        message:
          doc.doc_type === 'QT'
            ? `เปลี่ยนสถานะใบเสนอราคา ${doc.doc_id} เป็น Submitted (พร้อมส่งลูกค้า — ยังไม่นับรายได้และยังไม่ตัดสต็อก)`
            : `ยืนยันเอกสาร ${doc.doc_id} ยอด ฿${formatThb(doc.gross_amount)}?\n• ระบบจะตั้งลูกหนี้ค้างรับ/ลงบัญชีรายรับ และตัดสต็อกสินค้า (ถ้ามี) ทันที\n• หลัง Submit แล้วจะไม่สามารถแก้ไขตัวเลขในฉบับนี้ได้`,
        confirmLabel: 'ยืนยัน Submit',
        variant: 'primary' as const,
      };
    }
    if (pendingAction.type === 'cashSale') {
      return {
        title: `ยืนยันขายสด ${doc.doc_id} (Submit & รับเงินทันที)`,
        message:
          `ยืนยันขายสดเอกสาร ${doc.doc_id} ยอดรวม ฿${formatThb(doc.gross_amount)}?\n` +
          '• ระบบจะ Submit เอกสาร ตัดสต็อกสินค้า (ถ้ามี) และบันทึกรับชำระเงินครบ 100% ทันที',
        confirmLabel: 'ยืนยันขายสด (Paid)',
        variant: 'primary' as const,
      };
    }
    if (pendingAction.type === 'deleteDraft') {
      return {
        title: `ลบฉบับร่าง ${doc.doc_id}`,
        message: `ต้องการลบเอกสารฉบับร่าง ${doc.doc_id} ถาวรใช่หรือไม่? (ฉบับร่างนี้ยังไม่ถูกบันทึกบัญชี)`,
        confirmLabel: 'ลบฉบับร่าง',
        variant: 'danger' as const,
      };
    }
    return {
      title: `ยกเลิกเอกสาร ${doc.doc_id}`,
      message:
        `ต้องการยกเลิกเอกสาร ${doc.doc_id} (สถานะปัจจุบัน: ${doc.status}) ใช่หรือไม่?\n` +
        (doc.stock_deducted
          ? '• ระบบจะคืนสต็อกสินค้ากลับเข้าคลัง (Stock Ledger IN) อัตโนมัติ\n'
          : '') +
        '• รายการบัญชีรายรับที่เชื่อมกับบิลนี้จะถูกนำออกจากยอดรับรู้',
      confirmLabel: 'ยืนยันยกเลิกเอกสาร',
      variant: 'danger' as const,
    };
  })();

  const payModalProgress = paymentModalDoc
    ? getDocumentPaymentProgress(paymentModalDoc)
    : null;
  const estInstWht = paymentModalDoc
    ? round2(payAmountGross * (paymentModalDoc.wht_rate || 0))
    : 0;
  const estInstNet = round2(payAmountGross - estInstWht);

  if (modalOpen) {
    return (
      <DocumentFormModal
        initialDoc={editingDoc}
        defaultDocType={defaultDocType}
        storageMode={storageMode}
        existingDocIds={dataset.documents.map((d) => d.doc_id)}
        customers={dataset.customers}
        items={dataset.items}
        settings={dataset.settings}
        onClose={() => setModalOpen(false)}
        onSave={saveDraftDocument}
        onCashSale={cashSaleDocument}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-slate-900">
            ระบบเอกสารซื้อขาย (Quotations, Sales Invoices &amp; Credit Notes)
          </h2>
          <p className="text-xs text-slate-500">
            รองรับมัดจำ/ชำระบางส่วน (Partial), ใบลดหนี้ (CN) พร้อมคืนสต็อก, และพิมพ์ใบแจ้งหนี้ QR PromptPay
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openCreateModal('QT')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-navy text-brand-navy text-xs font-semibold hover:bg-slate-50"
          >
            <FilePlus2 className="w-4 h-4" /> + ใบเสนอราคา (QT)
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('INV')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-emerald text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm"
          >
            <FilePlus2 className="w-4 h-4" /> + ใบแจ้งหนี้ / ออเดอร์ (INV)
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-xl border border-slate-200 shadow-sm text-xs">
        {[
          { id: 'ALL', label: `ทั้งหมด (${dataset.documents.length})` },
          {
            id: 'QT',
            label: `ใบเสนอราคา QT (${dataset.documents.filter((d) => d.doc_type === 'QT').length})`,
          },
          {
            id: 'INV',
            label: `ใบแจ้งหนี้ INV (${dataset.documents.filter((d) => d.doc_type === 'INV').length})`,
          },
          {
            id: 'CN',
            label: `ใบลดหนี้ CN (${dataset.documents.filter((d) => d.doc_type === 'CN').length})`,
          },
          {
            id: 'Draft',
            label: `ฉบับร่าง (${dataset.documents.filter((d) => d.status === 'Draft').length})`,
          },
          {
            id: 'Submitted',
            label: `รอรับชำระ (${dataset.documents.filter((d) => d.status === 'Submitted').length})`,
          },
          {
            id: 'Partial',
            label: `ชำระบางส่วน (${dataset.documents.filter((d) => d.status === 'Partial').length})`,
          },
          {
            id: 'Paid',
            label: `ชำระแล้ว (${dataset.documents.filter((d) => d.status === 'Paid').length})`,
          },
          {
            id: 'Cancelled',
            label: `ยกเลิก (${dataset.documents.filter((d) => d.status === 'Cancelled').length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition ${
              filterTab === tab.id
                ? 'bg-brand-navy text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Date Range Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm text-xs">
        <div className="relative flex-1 min-w-[210px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาเลขที่เอกสาร, ชื่อลูกค้า, รายการสินค้า, หมายเหตุ, โน้ตภายใน..."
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
        {(hasActiveSearchOrDate || filterTab !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              setFilterTab('ALL');
              setSearchQuery('');
              setDateFrom('');
              setDateTo('');
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 font-semibold"
          >
            ล้างตัวกรอง
          </button>
        )}
        <span className="ml-auto text-[11px] font-semibold text-slate-500">
          แสดง {filtered.length} / {sortedDocuments.length} รายการ
        </span>
      </div>

      {/* Documents Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="p-3 text-left">เลขที่</th>
              <th className="p-3 text-center">ประเภท</th>
              <th className="p-3 text-left">วันที่ / ครบกำหนด</th>
              <th className="p-3 text-left">ลูกค้า &amp; รายการ</th>
              <th className="p-3 text-right">ยอดรวม</th>
              <th className="p-3 text-right">WHT / สุทธิ</th>
              <th className="p-3 text-center">สถานะ</th>
              <th className="p-3 text-right">ดำเนินการ</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-400">
                  ไม่พบเอกสารที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              filtered.map((doc) => {
                const prog = getDocumentPaymentProgress(doc);
                return (
                  <tr key={doc.doc_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                    <td className="p-3 font-mono font-bold text-brand-navy whitespace-nowrap">
                      <div>{doc.doc_id}</div>
                      {doc.source_inv_id && (
                        <div className="text-[10px] font-normal text-rose-600">
                          อ้างอิง: {doc.source_inv_id}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          doc.doc_type === 'QT'
                            ? 'bg-purple-100 text-purple-800'
                            : doc.doc_type === 'CN'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {doc.doc_type}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap text-slate-600">
                      <div>{formatThaiDate(doc.date)}</div>
                      <div className="text-[11px] text-slate-400">
                        ครบกำหนด {formatThaiDate(doc.due_date)}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900">
                        {doc.customer_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {doc.items.map((l) => `${l.item_name} (x${l.qty})`).join(', ')}
                      </div>
                      {doc.internal_notes && (
                        <div className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-900">
                          <Lock className="w-2.5 h-2.5 shrink-0" />
                          <span>โน้ตภายใน: {doc.internal_notes}</span>
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right font-semibold whitespace-nowrap">
                      <div>
                        {doc.doc_type === 'CN' ? '-' : ''}฿{formatThb(doc.gross_amount)}
                      </div>
                      {(doc.vat_amount ?? 0) > 0 && (
                        <div className="text-[11px] font-normal text-sky-700">
                          +VAT ฿{formatThb(doc.vat_amount ?? 0)}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="text-slate-900 font-semibold">
                        {doc.doc_type === 'CN' ? '-' : ''}฿{formatThb(doc.net_receivable)}
                      </div>
                      {doc.wht_amount > 0 && (
                        <div className="text-[11px] text-amber-700">
                          WHT -฿{formatThb(doc.wht_amount, 0)}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <StatusBadge status={doc.status} />
                      {doc.status === 'Partial' && (
                        <div className="text-[10px] text-sky-700 mt-1">
                          รับแล้ว ฿{formatThb(prog.paidGross, 0)} / ค้าง ฿
                          {formatThb(prog.remainingGross, 0)}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap space-x-1">
                      {doc.status === 'Draft' && (
                        <>
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => {
                              setEditingDoc(doc);
                              setDefaultDocType(doc.doc_type);
                              setModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            title="แก้ไขฉบับร่าง"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => setPendingAction({ type: 'deleteDraft', doc })}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                            title="ลบฉบับร่าง"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => setPendingAction({ type: 'submit', doc })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark disabled:opacity-50"
                            title="ยืนยันเอกสาร (Submit)"
                          >
                            <Send className="w-3 h-3" /> Submit
                          </button>
                          {doc.doc_type === 'INV' && (
                            <button
                              type="button"
                              disabled={mutating}
                              onClick={() => setPendingAction({ type: 'cashSale', doc })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-emerald text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
                              title="Submit ตัดสต็อก และรับเงินครบ 100% ในคลิกเดียว"
                            >
                              <Zap className="w-3 h-3" /> ขายสด
                            </button>
                          )}
                        </>
                      )}
                      {doc.doc_type === 'QT' && doc.status !== 'Cancelled' && (
                        <button
                          type="button"
                          disabled={mutating}
                          onClick={() => void convertQtToInv(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 text-white font-semibold hover:bg-purple-700 disabled:opacity-50"
                          title="แปลงใบเสนอราคาเป็นใบแจ้งหนี้ใน 1 คลิก"
                        >
                          <ArrowRightLeft className="w-3 h-3" /> 1-Click QT→INV
                        </button>
                      )}
                      {doc.doc_type === 'INV' &&
                        (doc.status === 'Submitted' || doc.status === 'Partial') && (
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => openPaymentModal(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-emerald text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" /> รับชำระ
                          </button>
                        )}
                      {doc.doc_type === 'INV' &&
                        (doc.status === 'Submitted' ||
                          doc.status === 'Partial' ||
                          doc.status === 'Paid') && (
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => openCreditNoteModal(doc)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 font-semibold disabled:opacity-50"
                            title="ออกใบลดหนี้ (CN)"
                          >
                            <FileMinus2 className="w-3 h-3" /> CN
                          </button>
                        )}
                      {doc.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => triggerPrint(doc)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold"
                          title="พิมพ์ / บันทึกเป็น PDF A4"
                        >
                          <Printer className="w-3 h-3" /> PDF
                        </button>
                      )}
                      {doc.status !== 'Cancelled' && doc.doc_type !== 'CN' && (
                        <button
                          type="button"
                          disabled={mutating}
                          onClick={() => setPendingAction({ type: 'cancel', doc })}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          title="ยกเลิกเอกสาร (คืนสต็อกอัตโนมัติถ้าตัดแล้ว)"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Documents Table close */}

      {/* Partial / Full Payment Modal */}
      {paymentModalDoc && payModalProgress && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-bold text-base text-brand-navy">
                บันทึกรับชำระเงิน (มัดจำ/เต็มจำนวน): {paymentModalDoc.doc_id}
              </h3>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setPaymentModalDoc(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1 mb-4">
              <div>ลูกค้า: <strong>{paymentModalDoc.customer_name}</strong></div>
              <div>
                ยอดเต็ม: ฿{formatThb(paymentModalDoc.gross_amount)} · รับแล้ว: ฿
                {formatThb(payModalProgress.paidGross)} ·{' '}
                <strong className="text-brand-navy">
                  คงเหลือ: ฿{formatThb(payModalProgress.remainingGross)}
                </strong>
              </div>
            </div>
            <form onSubmit={handleConfirmPayment} className="space-y-3 text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPayAmountGross(round2(payModalProgress.remainingGross * 0.5))
                  }
                  className="px-2.5 py-1 rounded-lg border border-sky-300 bg-sky-50 text-sky-800 font-semibold hover:bg-sky-100"
                >
                  มัดจำ/งวด 50%
                </button>
                <button
                  type="button"
                  onClick={() => setPayAmountGross(payModalProgress.remainingGross)}
                  className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100"
                >
                  รับชำระคงเหลือทั้งหมด (100%)
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    ยอดฐานที่รับชำระงวดนี้ (บาท)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    max={payModalProgress.remainingGross}
                    step="0.01"
                    required
                    value={payAmountGross || ''}
                    onChange={(e) => setPayAmountGross(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    วันที่รับเงินจริง
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ช่องทางรับชำระ
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="โอนบัญชี / PromptPay">โอนบัญชี / PromptPay</option>
                  <option value="เงินสด">เงินสด</option>
                  <option value="เช็ค / บัตรเครดิต">เช็ค / บัตรเครดิต</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  หมายเหตุ / เลขที่อ้างอิงสลิป
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="เช่น งวดมัดจำ 50% ก่อนเริ่มงาน"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950">
                WHT งวดนี้: -฿{formatThb(estInstWht)} ·{' '}
                <strong>เงินโอนเข้าบัญชีสุทธิ: ฿{formatThb(estInstNet)}</strong>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setPaymentModalDoc(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy || payAmountGross <= 0}
                  className="px-4 py-2 rounded-lg bg-brand-emerald text-white font-semibold disabled:opacity-50"
                >
                  {actionBusy ? 'กำลังบันทึก...' : 'บันทึกรับชำระ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credit Note Modal */}
      {cnModalDoc && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-bold text-base text-brand-navy">
                ออกใบลดหนี้ (Credit Note): อ้างอิง {cnModalDoc.doc_id}
              </h3>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setCnModalDoc(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              {cnModalDoc.customer_name} · ยอดบิลเดิม ฿
              {formatThb(cnModalDoc.gross_amount)}
            </p>
            <form onSubmit={handleConfirmCreditNote} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    ยอดลดหนี้ (บาท)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    max={cnModalDoc.gross_amount}
                    step="0.01"
                    required
                    value={cnAmountGross || ''}
                    onChange={(e) => setCnAmountGross(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    วันที่ใบลดหนี้
                  </label>
                  <input
                    type="date"
                    required
                    value={cnDate}
                    onChange={(e) => setCnDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  สาเหตุการลดหนี้ / คืนสินค้า
                </label>
                <input
                  type="text"
                  required
                  value={cnReason}
                  onChange={(e) => setCnReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {cnModalDoc.stock_deducted && (
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                  <input
                    type="checkbox"
                    checked={cnRestock}
                    onChange={(e) => setCnRestock(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  รับคืนสินค้าจากบิลนี้กลับเข้าสต็อก (Stock Ledger IN)
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setCnModalDoc(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy || cnAmountGross <= 0}
                  className="px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
                >
                  {actionBusy ? 'กำลังออก CN...' : 'ยืนยันออกใบลดหนี้ (CN)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {dialogConfig && (
        <ConfirmDialog
          open={pendingAction !== null}
          title={dialogConfig.title}
          message={dialogConfig.message}
          confirmLabel={dialogConfig.confirmLabel}
          variant={dialogConfig.variant}
          busy={actionBusy}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => void handleConfirmPending()}
        />
      )}
    </div>
  );
};
