import React, { useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  FilePlus2,
  Pencil,
  Printer,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import { getTodayYmd } from '../domain/calculations';
import { formatThaiDate, formatThb } from '../domain/formatters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { StatusBadge } from '../components/common/StatusBadge';
import { DocumentFormModal } from '../components/documents/DocumentFormModal';
import type { BusinessDocument, DocType } from '../types/solonexos';

type PendingAction =
  | { type: 'submit'; doc: BusinessDocument }
  | { type: 'paid'; doc: BusinessDocument }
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
    markDocumentPaid,
    cancelDocument,
    convertQtToInv,
    triggerPrint,
  } = useSoloNex();

  const [filterTab, setFilterTab] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [defaultDocType, setDefaultDocType] = useState<DocType>('INV');
  const [editingDoc, setEditingDoc] = useState<BusinessDocument | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const effectiveToday =
    storageMode === 'demo' && dataset.settings.demoAsOfDate
      ? dataset.settings.demoAsOfDate
      : getTodayYmd();

  const sortedDocuments = [...dataset.documents].sort(
    (a, b) => b.date.localeCompare(a.date) || b.doc_id.localeCompare(a.doc_id),
  );

  const filtered = sortedDocuments.filter((doc) => {
    if (filterTab === 'QT') return doc.doc_type === 'QT';
    if (filterTab === 'INV') return doc.doc_type === 'INV';
    if (filterTab === 'Draft') return doc.status === 'Draft';
    if (filterTab === 'Submitted') return doc.status === 'Submitted';
    if (filterTab === 'Paid') return doc.status === 'Paid';
    if (filterTab === 'Cancelled') return doc.status === 'Cancelled';
    return true;
  });

  const openCreateModal = (type: DocType) => {
    setEditingDoc(null);
    setDefaultDocType(type);
    setModalOpen(true);
  };

  const handleConfirmPending = async (selectedDate?: string) => {
    if (!pendingAction || actionBusy) return;
    setActionBusy(true);
    try {
      if (pendingAction.type === 'submit') {
        await submitDocument(pendingAction.doc.doc_id);
      } else if (pendingAction.type === 'paid') {
        await markDocumentPaid(
          pendingAction.doc.doc_id,
          selectedDate || effectiveToday,
        );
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
    if (pendingAction.type === 'paid') {
      return {
        title: `บันทึกรับชำระเงิน ${doc.doc_id}`,
        message: `ยอดเรียกเก็บ: ฿${formatThb(doc.gross_amount)}${
          doc.wht_amount > 0
            ? ` · หัก ณ ที่จ่าย -฿${formatThb(doc.wht_amount)} · รับสุทธิ ฿${formatThb(doc.net_receivable)}`
            : ''
        }`,
        confirmLabel: 'ยืนยันรับเงินแล้ว',
        variant: 'primary' as const,
        dateLabel: 'วันที่รับโอน / ชำระเงินจริง',
        defaultDate: effectiveToday,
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-slate-900">
            ระบบเอกสารซื้อขาย (Quotations &amp; Sales Invoices)
          </h2>
          <p className="text-xs text-slate-500">
            วงจรเอกสารแบบ ERPNext: Draft (ยังไม่นับรายได้) → Submitted (ตัดสต็อก/ตั้งลูกหนี้) → Paid (รับชำระแล้ว)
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
            label: `ใบแจ้งหนี้/ออเดอร์ INV (${dataset.documents.filter((d) => d.doc_type === 'INV').length})`,
          },
          {
            id: 'Draft',
            label: `ฉบับร่าง Draft (${dataset.documents.filter((d) => d.status === 'Draft').length})`,
          },
          {
            id: 'Submitted',
            label: `รอรับชำระ Submitted (${dataset.documents.filter((d) => d.status === 'Submitted').length})`,
          },
          {
            id: 'Paid',
            label: `ชำระแล้ว Paid (${dataset.documents.filter((d) => d.status === 'Paid').length})`,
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
            {filtered.map((doc) => (
              <tr key={doc.doc_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                <td className="p-3 font-mono font-bold text-brand-navy whitespace-nowrap">
                  {doc.doc_id}
                </td>
                <td className="p-3 text-center">
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                      doc.doc_type === 'QT'
                        ? 'bg-purple-100 text-purple-800'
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
                </td>
                <td className="p-3 text-right font-semibold whitespace-nowrap">
                  ฿{formatThb(doc.gross_amount)}
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  <div className="text-slate-900 font-semibold">
                    ฿{formatThb(doc.net_receivable)}
                  </div>
                  {doc.wht_amount > 0 && (
                    <div className="text-[11px] text-amber-700">
                      WHT -฿{formatThb(doc.wht_amount, 0)}
                    </div>
                  )}
                </td>
                <td className="p-3 text-center whitespace-nowrap">
                  <StatusBadge status={doc.status} />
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
                  {doc.doc_type === 'INV' && doc.status === 'Submitted' && (
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => setPendingAction({ type: 'paid', doc })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-emerald text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3 h-3" /> รับชำระ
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
                  {doc.status !== 'Cancelled' && (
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
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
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
        />
      )}

      {dialogConfig && (
        <ConfirmDialog
          open={pendingAction !== null}
          title={dialogConfig.title}
          message={dialogConfig.message}
          confirmLabel={dialogConfig.confirmLabel}
          variant={dialogConfig.variant}
          dateLabel={dialogConfig.dateLabel}
          defaultDate={dialogConfig.defaultDate}
          busy={actionBusy}
          onCancel={() => setPendingAction(null)}
          onConfirm={handleConfirmPending}
        />
      )}
    </div>
  );
};
