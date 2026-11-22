import React, { useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import {
  assertSafeDocId,
  generateNextId,
} from '../domain/documentLifecycle';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import type { Customer, CustomerType } from '../types/solonexos';

const EMPTY_CUSTOMER: Customer = {
  customer_id: '',
  name: '',
  customer_type: 'B2B',
  phone: '',
  email: '',
  province: '',
  tax_id: '',
  notes: '',
};

export const CustomersPage: React.FC = () => {
  const { dataset, upsertCustomer, deleteCustomer, notify } = useSoloNex();
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Customer | null>(null);

  const filtered = dataset.customers.filter((c) => {
    const matchType =
      filterType === 'ALL' || c.customer_type === filterType;
    const q = search.trim().toLowerCase();
    const matchQuery =
      !q ||
      c.customer_id.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.province.toLowerCase().includes(q);
    return matchType && matchQuery;
  });

  const handleOpenNew = () => {
    const nextId = generateNextId(
      'CUST-',
      dataset.customers.map((c) => c.customer_id),
    );
    setEditing({ ...EMPTY_CUSTOMER, customer_id: nextId });
    setIsNew(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      const safeId = assertSafeDocId(editing.customer_id, 'รหัสลูกค้า');
      if (
        isNew &&
        dataset.customers.some((c) => c.customer_id === safeId)
      ) {
        notify('error', `รหัสลูกค้า ${safeId} มีอยู่แล้ว กรุณาใช้รหัสอื่น`);
        return;
      }
      setSaving(true);
      const ok = await upsertCustomer({ ...editing, customer_id: safeId });
      if (ok) setEditing(null);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'รหัสลูกค้าไม่ถูกต้อง',
      );
    } finally {
      setSaving(false);
    }
  };

  const refCountForDelete = confirmDelete
    ? dataset.documents.filter((d) => d.customer_id === confirmDelete.customer_id)
        .length
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-slate-900">
            ฐานข้อมูลลูกค้าและช่องทางขาย (CRM)
          </h2>
          <p className="text-xs text-slate-500">
            จัดการรายชื่อลูกค้า B2B/SME/Retail และเลขผู้เสียภาษี 13 หลักสำหรับออกใบแจ้งหนี้และ WHT
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-emerald text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm"
        >
          <Plus className="w-4 h-4" /> เพิ่มลูกค้าใหม่
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap gap-3 items-center shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหารหัส, ชื่อลูกค้า หรือจังหวัด..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="text-xs rounded-lg border border-slate-300 px-3 py-2"
        >
          <option value="ALL">ทุกประเภท ({dataset.customers.length})</option>
          <option value="B2B">B2B (นิติบุคคล/หัก ณ ที่จ่าย)</option>
          <option value="SME">SME (ร้านค้า/บุคคลธรรมดา)</option>
          <option value="Retail">Retail (ลูกค้าปลีกตรง)</option>
          <option value="Platform">Platform (TikTok/Shopee)</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="p-3 text-left">รหัส</th>
              <th className="p-3 text-left">ชื่อลูกค้า / ช่องทางขาย</th>
              <th className="p-3 text-center">ประเภท</th>
              <th className="p-3 text-left">จังหวัด / โทร</th>
              <th className="p-3 text-left">เลขผู้เสียภาษี 13 หลัก</th>
              <th className="p-3 text-left">หมายเหตุ</th>
              <th className="p-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((cust) => (
              <tr key={cust.customer_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                <td className="p-3 font-mono font-semibold text-brand-navy">
                  {cust.customer_id}
                </td>
                <td className="p-3">
                  <div className="font-semibold text-slate-900">{cust.name}</div>
                  <div className="text-[11px] text-slate-500">{cust.email || '-'}</div>
                </td>
                <td className="p-3 text-center">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    {cust.customer_type}
                  </span>
                </td>
                <td className="p-3 text-slate-700">
                  <div>{cust.province || '-'}</div>
                  <div className="text-[11px] text-slate-500">{cust.phone || '-'}</div>
                </td>
                <td className="p-3 font-mono text-slate-700">{cust.tax_id || '-'}</td>
                <td className="p-3 text-slate-600 max-w-xs">{cust.notes || '-'}</td>
                <td className="p-3 text-right space-x-1 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing({ ...cust });
                      setIsNew(false);
                    }}
                    className="p-1.5 rounded-lg text-brand-navy hover:bg-slate-100"
                    title="แก้ไข"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(cust)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    title="ลบ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading font-bold text-lg text-brand-navy">
                {isNew ? 'เพิ่มลูกค้าใหม่' : `แก้ไข ${editing.customer_id}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    รหัสลูกค้า
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isNew}
                    value={editing.customer_id}
                    onChange={(e) =>
                      setEditing({ ...editing, customer_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    ประเภท
                  </label>
                  <select
                    value={editing.customer_type}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        customer_type: e.target.value as CustomerType,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="B2B">B2B</option>
                    <option value="SME">SME</option>
                    <option value="Retail">Retail</option>
                    <option value="Platform">Platform</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ชื่อลูกค้า / บริษัท / ช่องทาง
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    โทรศัพท์
                  </label>
                  <input
                    type="text"
                    value={editing.phone}
                    onChange={(e) =>
                      setEditing({ ...editing, phone: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    อีเมล
                  </label>
                  <input
                    type="email"
                    value={editing.email}
                    onChange={(e) =>
                      setEditing({ ...editing, email: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    จังหวัด
                  </label>
                  <input
                    type="text"
                    value={editing.province}
                    onChange={(e) =>
                      setEditing({ ...editing, province: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    เลขผู้เสียภาษี 13 หลัก
                  </label>
                  <input
                    type="text"
                    value={editing.tax_id}
                    onChange={(e) =>
                      setEditing({ ...editing, tax_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  หมายเหตุ
                </label>
                <input
                  type="text"
                  value={editing.notes}
                  onChange={(e) =>
                    setEditing({ ...editing, notes: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-brand-emerald text-white font-semibold disabled:opacity-50"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete !== null}
        title="ยืนยันลบข้อมูลลูกค้า"
        message={
          confirmDelete
            ? `ต้องการลบ "${confirmDelete.name}" (${confirmDelete.customer_id}) ใช่หรือไม่?` +
              (refCountForDelete > 0
                ? `\n\nคำเตือน: ลูกค้ารายนี้ถูกอ้างอิงอยู่ในเอกสารแล้ว ${refCountForDelete} ฉบับ การลบอาจทำให้ข้อมูลเลขผู้เสียภาษี/ที่อยู่บน PDF เดิมแสดงไม่ครบ`
                : '')
            : ''
        }
        confirmLabel="ลบลูกค้า"
        variant="danger"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await deleteCustomer(confirmDelete.customer_id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
};
