import React, { useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import {
  assertSafeDocId,
  generateNextId,
} from '../domain/documentLifecycle';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import type { ContactRole, Customer, CustomerType } from '../types/solonexos';

const EMPTY_CUSTOMER: Customer = {
  customer_id: '',
  name: '',
  customer_type: 'B2B',
  contact_role: 'customer',
  phone: '',
  email: '',
  province: '',
  tax_id: '',
  branch_code: '00000',
  address: '',
  notes: '',
};

const ROLE_BADGE_MAP: Record<
  ContactRole,
  { label: string; className: string }
> = {
  customer: { label: 'ลูกค้า', className: 'bg-sky-100 text-sky-800' },
  vendor: {
    label: 'ผู้จำหน่าย / Outsource',
    className: 'bg-amber-100 text-amber-900',
  },
  both: {
    label: 'ลูกค้า & ผู้จำหน่าย',
    className: 'bg-purple-100 text-purple-800',
  },
};

export const CustomersPage: React.FC = () => {
  const { dataset, upsertCustomer, deleteCustomer, notify } = useSoloNex();
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterRole, setFilterRole] = useState<'ALL' | ContactRole>('ALL');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Customer | null>(null);

  const getRole = (c: Customer): ContactRole => c.contact_role ?? 'customer';

  const filtered = dataset.customers.filter((c) => {
    const matchRole = filterRole === 'ALL' || getRole(c) === filterRole;
    const matchType =
      filterType === 'ALL' || c.customer_type === filterType;
    const q = search.trim().toLowerCase();
    const matchQuery =
      !q ||
      c.customer_id.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.province.toLowerCase().includes(q) ||
      c.tax_id.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.address ?? '').toLowerCase().includes(q);
    return matchRole && matchType && matchQuery;
  });

  const handleOpenNew = (presetRole: ContactRole = 'customer') => {
    const prefix = presetRole === 'vendor' ? 'VEND-' : 'CUST-';
    const nextId = generateNextId(
      prefix,
      dataset.customers.map((c) => c.customer_id),
    );
    setEditing({
      ...EMPTY_CUSTOMER,
      customer_id: nextId,
      contact_role: presetRole,
      customer_type: presetRole === 'vendor' ? 'SME' : 'B2B',
    });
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
            สมุดผู้ติดต่อ — ลูกค้า &amp; ผู้จำหน่าย (Contacts / CRM)
          </h2>
          <p className="text-xs text-slate-500">
            จัดการรายชื่อลูกค้าและผู้จำหน่าย/Outsource พร้อมเลขผู้เสียภาษี 13 หลักและที่อยู่สำหรับ Auto-fill ใบ 50 ทวิ / ภาษีซื้อ
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleOpenNew('vendor')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100"
          >
            <Plus className="w-4 h-4" /> + เพิ่มผู้จำหน่าย / Outsource
          </button>
          <button
            type="button"
            onClick={() => handleOpenNew('customer')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-emerald text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm"
          >
            <Plus className="w-4 h-4" /> + เพิ่มลูกค้าใหม่
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-sm text-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'ALL' as const, label: `ทั้งหมด (${dataset.customers.length})` },
            {
              id: 'customer' as const,
              label: `ลูกค้า (${dataset.customers.filter((c) => getRole(c) === 'customer').length})`,
            },
            {
              id: 'vendor' as const,
              label: `ผู้จำหน่าย / Outsource (${dataset.customers.filter((c) => getRole(c) === 'vendor').length})`,
            },
            {
              id: 'both' as const,
              label: `ทั้งคู่ (${dataset.customers.filter((c) => getRole(c) === 'both').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterRole(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                filterRole === tab.id
                  ? 'bg-brand-navy text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 items-center pt-1 border-t border-slate-100">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัส, ชื่อ, Tax ID 13 หลัก, เบอร์โทร, จังหวัด หรือที่อยู่..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="text-xs rounded-lg border border-slate-300 px-3 py-2"
          >
            <option value="ALL">ทุกประเภทนิติกรรม ({dataset.customers.length})</option>
            <option value="B2B">B2B (นิติบุคคล/หัก ณ ที่จ่าย)</option>
            <option value="SME">SME (ร้านค้า/บุคคลธรรมดา)</option>
            <option value="Retail">Retail (ลูกค้าปลีกตรง)</option>
            <option value="Platform">Platform (TikTok/Shopee)</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="p-3 text-left">รหัส</th>
              <th className="p-3 text-left">ชื่อผู้ติดต่อ / ช่องทาง</th>
              <th className="p-3 text-center">บทบาท / ประเภท</th>
              <th className="p-3 text-left">ที่อยู่ / จังหวัด / โทร</th>
              <th className="p-3 text-left">เลขผู้เสียภาษี 13 หลัก</th>
              <th className="p-3 text-left">หมายเหตุ</th>
              <th className="p-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-400">
                  ไม่พบรายชื่อผู้ติดต่อที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              filtered.map((cust) => {
                const role = getRole(cust);
                const roleBadge = ROLE_BADGE_MAP[role];
                return (
                  <tr key={cust.customer_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                    <td className="p-3 font-mono font-semibold text-brand-navy whitespace-nowrap">
                      {cust.customer_id}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900">{cust.name}</div>
                      <div className="text-[11px] text-slate-500">{cust.email || '-'}</div>
                    </td>
                    <td className="p-3 text-center whitespace-nowrap space-y-1">
                      <div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${roleBadge.className}`}
                        >
                          {roleBadge.label}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 font-semibold">
                        {cust.customer_type}
                      </div>
                    </td>
                    <td className="p-3 text-slate-700 max-w-xs">
                      <div>{cust.province || '-'}</div>
                      {cust.address && (
                        <div className="text-[11px] text-slate-500 truncate" title={cust.address}>
                          {cust.address}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-400">{cust.phone || '-'}</div>
                    </td>
                    <td className="p-3 font-mono text-slate-700 whitespace-nowrap">
                      <div>{cust.tax_id || '-'}</div>
                      <div className="text-[10px] text-slate-400">
                        สาขา: {cust.branch_code || '00000'}
                      </div>
                    </td>
                    <td className="p-3 text-slate-600 max-w-xs">{cust.notes || '-'}</td>
                    <td className="p-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing({
                            ...cust,
                            contact_role: cust.contact_role ?? 'customer',
                            branch_code: cust.branch_code ?? '00000',
                            address: cust.address ?? '',
                          });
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
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading font-bold text-lg text-brand-navy">
                {isNew
                  ? editing.contact_role === 'vendor'
                    ? 'เพิ่มผู้จำหน่าย / Outsource ใหม่'
                    : 'เพิ่มผู้ติดต่อใหม่'
                  : `แก้ไข ${editing.customer_id}`}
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    รหัสผู้ติดต่อ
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
                    บทบาทผู้ติดต่อ
                  </label>
                  <select
                    value={editing.contact_role ?? 'customer'}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        contact_role: e.target.value as ContactRole,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                  >
                    <option value="customer">ลูกค้า (Customer)</option>
                    <option value="vendor">ผู้จำหน่าย / Outsource (Vendor)</option>
                    <option value="both">ทั้งลูกค้า &amp; ผู้จำหน่าย</option>
                  </select>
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
                    <option value="B2B">B2B (นิติบุคคล)</option>
                    <option value="SME">SME (ร้านค้า/บุคคลธรรมดา)</option>
                    <option value="Retail">Retail (ลูกค้าปลีกตรง)</option>
                    <option value="Platform">Platform</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ชื่อลูกค้า / ผู้จำหน่าย / บริษัท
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    รหัสสาขา (5 หลัก)
                  </label>
                  <input
                    type="text"
                    value={editing.branch_code ?? '00000'}
                    onChange={(e) =>
                      setEditing({ ...editing, branch_code: e.target.value })
                    }
                    placeholder="00000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ที่อยู่เต็ม (สำหรับใบแจ้งหนี้ / หนังสือรับรอง 50 ทวิ)
                </label>
                <input
                  type="text"
                  value={editing.address ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, address: e.target.value })
                  }
                  placeholder="เลขที่ อาคาร ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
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
