import React, { useState } from 'react';
import { ArrowUpDown, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import { getTodayYmd, round2 } from '../domain/calculations';
import {
  assertSafeDocId,
  generateNextId,
} from '../domain/documentLifecycle';
import { formatThaiDate, formatThb } from '../domain/formatters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import type { Item, ItemType, StockDirection } from '../types/solonexos';

export const ItemsPage: React.FC = () => {
  const {
    dataset,
    storageMode,
    upsertItem,
    deleteItem,
    adjustStock,
    can,
    notify,
  } = useSoloNex();
  const isRetail = dataset.settings.businessMode === 'retail';
  const canWriteLedger = can('ledger:write');

  const [editing, setEditing] = useState<Item | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [savingItem, setSavingItem] = useState(false);

  const [stockModalItem, setStockModalItem] = useState<Item | null>(null);
  const [adjDirection, setAdjDirection] = useState<StockDirection>('IN');
  const [adjQty, setAdjQty] = useState<number>(10);
  const [adjNote, setAdjNote] = useState<string>('รับสินค้าเข้าคลังเพิ่มเติม');
  const [adjusting, setAdjusting] = useState(false);
  const [recordPurchaseExpense, setRecordPurchaseExpense] = useState(false);
  const [purchaseAmount, setPurchaseAmount] = useState<number>(0);
  const [purchaseHasVat, setPurchaseHasVat] = useState(false);
  const [purchaseVatAmount, setPurchaseVatAmount] = useState<number>(0);
  const [purchaseTaxInvoiceNo, setPurchaseTaxInvoiceNo] = useState('');
  const [purchaseVendorId, setPurchaseVendorId] = useState('');
  const [purchaseVendorName, setPurchaseVendorName] = useState('');
  const [purchaseVendorTaxId, setPurchaseVendorTaxId] = useState('');

  const vendorContacts = dataset.customers.filter(
    (c) => c.contact_role === 'vendor' || c.contact_role === 'both',
  );
  const otherContacts = dataset.customers.filter(
    (c) => c.contact_role !== 'vendor' && c.contact_role !== 'both',
  );

  const openStockAdjustModal = (item: Item) => {
    const defaultQty = 20;
    const defaultAmt = round2(defaultQty * item.cost_price);
    setStockModalItem(item);
    setAdjDirection('IN');
    setAdjQty(defaultQty);
    setAdjNote('เติมสต็อกสินค้าเข้าคลัง');
    setRecordPurchaseExpense(false);
    setPurchaseAmount(defaultAmt);
    setPurchaseHasVat(false);
    setPurchaseVatAmount(0);
    setPurchaseTaxInvoiceNo('');
    setPurchaseVendorId('');
    setPurchaseVendorName('');
    setPurchaseVendorTaxId('');
  };

  const handlePickPurchaseVendor = (contactId: string) => {
    setPurchaseVendorId(contactId);
    const contact = dataset.customers.find((c) => c.customer_id === contactId);
    if (!contact) return;
    setPurchaseVendorName(contact.name);
    setPurchaseVendorTaxId(contact.tax_id || '');
  };

  const [confirmDelete, setConfirmDelete] = useState<Item | null>(null);

  const handleOpenNew = () => {
    const prefix = isRetail ? 'SKU-' : 'SRV-';
    const nextId = generateNextId(
      prefix,
      dataset.items.map((it) => it.item_id),
    );
    setEditing({
      item_id: nextId,
      name: '',
      item_type: isRetail ? 'Product' : 'Service',
      unit: isRetail ? 'ชิ้น' : 'แพ็กเกจ',
      selling_price: 0,
      cost_price: 0,
      opening_stock: isRetail ? 50 : 0,
      current_stock: isRetail ? 50 : 0,
      reorder_point: isRetail ? 10 : 0,
    });
    setIsNew(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      const safeId = assertSafeDocId(editing.item_id, 'รหัสสินค้า/บริการ');
      if (isNew && dataset.items.some((it) => it.item_id === safeId)) {
        notify('error', `รหัส ${safeId} มีอยู่แล้ว กรุณาใช้รหัสอื่น`);
        return;
      }
      const cleanSelling = Math.max(0, Number(editing.selling_price) || 0);
      const cleanCost = Math.max(0, Number(editing.cost_price) || 0);
      const cleanOpening = Math.max(0, Math.round(editing.opening_stock || 0));
      const cleanReorder = Math.max(0, Math.round(editing.reorder_point || 0));

      const normalized: Item =
        editing.item_type === 'Service'
          ? {
              ...editing,
              item_id: safeId,
              selling_price: cleanSelling,
              cost_price: cleanCost,
              opening_stock: 0,
              current_stock: 0,
              reorder_point: 0,
            }
          : {
              ...editing,
              item_id: safeId,
              selling_price: cleanSelling,
              cost_price: cleanCost,
              opening_stock: cleanOpening,
              current_stock: isNew
                ? cleanOpening
                : Math.max(0, editing.current_stock),
              reorder_point: cleanReorder,
            };

      setSavingItem(true);
      const ok = await upsertItem(normalized);
      if (ok) setEditing(null);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'รหัสสินค้า/บริการไม่ถูกต้อง',
      );
    } finally {
      setSavingItem(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModalItem || adjusting) return;
    setAdjusting(true);
    try {
      const effectiveDate =
        storageMode === 'demo' && dataset.settings.demoAsOfDate
          ? dataset.settings.demoAsOfDate
          : getTodayYmd();
      const shouldRecordExpense =
        adjDirection === 'IN' && recordPurchaseExpense && canWriteLedger;
      const ok = await adjustStock(
        stockModalItem.item_id,
        adjDirection,
        adjQty,
        effectiveDate,
        adjNote,
        shouldRecordExpense
          ? {
              amount: purchaseAmount,
              vatAmount: purchaseHasVat ? purchaseVatAmount : 0,
              taxInvoiceNo: purchaseTaxInvoiceNo,
              vendorName: purchaseVendorName,
              vendorTaxId: purchaseVendorTaxId,
            }
          : undefined,
      );
      if (ok) setStockModalItem(null);
    } finally {
      setAdjusting(false);
    }
  };

  const sortedStockLedger = [...dataset.stockLedger].sort(
    (a, b) => b.date.localeCompare(a.date) || b.move_id.localeCompare(a.move_id),
  );

  const deleteDocRefCount = confirmDelete
    ? dataset.documents.filter((d) =>
        d.items.some((l) => l.item_id === confirmDelete.item_id),
      ).length
    : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold text-slate-900">
            {isRetail
              ? 'คลังสินค้าและจุดสั่งซื้อซ้ำ (Inventory & Stock)'
              : 'แคตตาล็อกแพ็กเกจบริการ (Service Items)'}
          </h2>
          <p className="text-xs text-slate-500">
            {isRetail
              ? 'ติดตามสต็อกคงเหลือ (current_stock) เทียบจุดแจ้งเตือน (reorder_point) และปรับสต็อก IN/OUT แบบ Audit Trail'
              : 'โหมดงานบริการซ่อนระบบคลังสินค้าอัตโนมัติ (สามารถสลับเป็น Retail ได้ที่หน้าตั้งค่า)'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-emerald text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm"
        >
          <Plus className="w-4 h-4" /> เพิ่ม{isRetail ? 'สินค้า/บริการ' : 'บริการใหม่'}
        </button>
      </div>

      {/* Items Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="p-3 text-left">รหัส</th>
              <th className="p-3 text-left">ชื่อสินค้า / บริการ</th>
              <th className="p-3 text-center">ประเภท</th>
              <th className="p-3 text-right">ราคาขาย</th>
              <th className="p-3 text-right">ต้นทุน/COGS</th>
              <th className="p-3 text-right">กำไรต่อหน่วย</th>
              {isRetail && (
                <>
                  <th className="p-3 text-right">สต็อกคงเหลือ</th>
                  <th className="p-3 text-right">จุดสั่งซื้อ</th>
                  <th className="p-3 text-center">สถานะสต็อก</th>
                </>
              )}
              <th className="p-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {dataset.items.map((item) => {
              const margin = item.selling_price - item.cost_price;
              const isLow =
                item.item_type === 'Product' &&
                item.current_stock <= item.reorder_point;
              return (
                <tr key={item.item_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                  <td className="p-3 font-mono font-semibold text-brand-navy">
                    {item.item_id}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    <div className="text-[11px] text-slate-500">หน่วยนับ: {item.unit}</div>
                  </td>
                  <td className="p-3 text-center">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                      {item.item_type}
                    </span>
                  </td>
                  <td className="p-3 text-right font-semibold">
                    ฿{formatThb(item.selling_price)}
                  </td>
                  <td className="p-3 text-right text-slate-600">
                    ฿{formatThb(item.cost_price)}
                  </td>
                  <td className="p-3 text-right font-semibold text-brand-emerald">
                    ฿{formatThb(margin)}
                  </td>
                  {isRetail && (
                    <>
                      <td className="p-3 text-right font-bold text-slate-900">
                        {item.item_type === 'Product'
                          ? `${item.current_stock} ${item.unit}`
                          : '-'}
                      </td>
                      <td className="p-3 text-right text-slate-500">
                        {item.item_type === 'Product' ? item.reorder_point : '-'}
                      </td>
                      <td className="p-3 text-center">
                        {item.item_type !== 'Product' ? (
                          <span className="text-slate-400">ไม่คุมสต็อก</span>
                        ) : isLow ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">
                            สต็อกต่ำ!
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                            ปกติ
                          </span>
                        )}
                      </td>
                    </>
                  )}
                  <td className="p-3 text-right space-x-1 whitespace-nowrap">
                    {isRetail && item.item_type === 'Product' && (
                      <button
                        type="button"
                        onClick={() => openStockAdjustModal(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 font-semibold"
                        title="ปรับยอดสต็อก IN/OUT"
                      >
                        <ArrowUpDown className="w-3 h-3" /> ปรับสต็อก
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditing({ ...item });
                        setIsNew(false);
                      }}
                      className="p-1.5 rounded-lg text-brand-navy hover:bg-slate-100"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Stock Ledger Audit Log */}
      {isRetail && (
        <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <h3 className="font-heading text-sm font-bold text-slate-900 mb-3">
            ประวัติความเคลื่อนไหวสต็อกแบบ Append-only (Stock Ledger Audit Log:{' '}
            {dataset.stockLedger.length} รายการ)
          </h3>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left">Move ID</th>
                  <th className="py-2 text-left">วันที่</th>
                  <th className="py-2 text-left">SKU</th>
                  <th className="py-2 text-left">อ้างอิง</th>
                  <th className="py-2 text-center">IN/OUT</th>
                  <th className="py-2 text-right">เปลี่ยนแปลง</th>
                  <th className="py-2 text-right">คงเหลือหลังทำ</th>
                  <th className="py-2 text-left pl-3">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {sortedStockLedger.map((m) => (
                  <tr key={m.move_id} className="border-b border-slate-100">
                    <td className="py-1.5 font-mono text-slate-700">{m.move_id}</td>
                    <td className="py-1.5">{formatThaiDate(m.date)}</td>
                    <td className="py-1.5 font-mono font-semibold">{m.item_id}</td>
                    <td className="py-1.5 font-mono text-brand-navy">{m.doc_ref}</td>
                    <td className="py-1.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          m.direction === 'IN'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {m.direction}
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-semibold">
                      {m.qty_change > 0 ? `+${m.qty_change}` : m.qty_change}
                    </td>
                    <td className="py-1.5 text-right font-bold">{m.balance_after}</td>
                    <td className="py-1.5 pl-3 text-slate-500">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Item Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading font-bold text-lg text-brand-navy">
                {isNew ? 'เพิ่มสินค้า / บริการใหม่' : `แก้ไข ${editing.item_id}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    รหัสสินค้า/บริการ
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isNew}
                    value={editing.item_id}
                    onChange={(e) =>
                      setEditing({ ...editing, item_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    ประเภท
                  </label>
                  <select
                    value={editing.item_type}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        item_type: e.target.value as ItemType,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="Service">Service (บริการ)</option>
                    <option value="Product">Product (สินค้าคุมสต็อก)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ชื่อรายการ
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    หน่วยนับ
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.unit}
                    onChange={(e) =>
                      setEditing({ ...editing, unit: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    ราคาขาย (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editing.selling_price}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        selling_price: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    ต้นทุน/COGS
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editing.cost_price}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        cost_price: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              {editing.item_type === 'Product' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      {isNew ? 'สต็อกตั้งต้น' : 'สต็อกตั้งต้น (ปรับยอดให้ใช้ปุ่มปรับสต็อก)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!isNew}
                      value={editing.opening_stock}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          opening_stock: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      จุดสั่งซื้อซ้ำ (Reorder Point)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editing.reorder_point}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          reorder_point: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingItem}
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="px-4 py-2 rounded-lg bg-brand-emerald text-white font-semibold disabled:opacity-50"
                >
                  {savingItem ? 'กำลังบันทึก...' : 'บันทึกรายการ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {stockModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-bold text-base text-brand-navy">
                ปรับสต็อกสินค้า: {stockModalItem.item_id}
              </h3>
              <button
                type="button"
                disabled={adjusting}
                onClick={() => setStockModalItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              {stockModalItem.name} · คงเหลือปัจจุบัน:{' '}
              <strong>
                {stockModalItem.current_stock} {stockModalItem.unit}
              </strong>{' '}
              · ต้นทุนอ้างอิง: ฿{formatThb(stockModalItem.cost_price)}/{stockModalItem.unit}
            </p>
            <form onSubmit={handleAdjustSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    ทิศทาง
                  </label>
                  <select
                    value={adjDirection}
                    onChange={(e) => {
                      const nextDir = e.target.value as StockDirection;
                      setAdjDirection(nextDir);
                      if (nextDir === 'OUT') {
                        setRecordPurchaseExpense(false);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="IN">รับเข้า (IN +)</option>
                    <option value="OUT">ปรับลด / เสียหาย (OUT -)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    จำนวน ({stockModalItem.unit})
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={adjQty}
                    onChange={(e) => {
                      const nextQty = Math.max(1, Number(e.target.value) || 0);
                      setAdjQty(nextQty);
                      if (adjDirection === 'IN' && stockModalItem) {
                        const nextAmt = round2(nextQty * stockModalItem.cost_price);
                        setPurchaseAmount(nextAmt);
                        if (purchaseHasVat) {
                          setPurchaseVatAmount(round2(nextAmt * 0.07));
                        }
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  สาเหตุ / หมายเหตุ
                </label>
                <input
                  type="text"
                  required
                  value={adjNote}
                  onChange={(e) => setAdjNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              {adjDirection === 'IN' && (
                canWriteLedger ? (
                  <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2.5">
                    <label className="inline-flex items-center gap-2 font-semibold text-sky-950">
                      <input
                        type="checkbox"
                        checked={recordPurchaseExpense}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRecordPurchaseExpense(checked);
                          if (checked && purchaseAmount <= 0) {
                            setPurchaseAmount(
                              round2(adjQty * stockModalItem.cost_price),
                            );
                          }
                        }}
                        className="rounded border-sky-400"
                      />
                      บันทึกรายจ่ายค่าซื้อสินค้า / ภาษีซื้อลงสมุดบัญชีพร้อมกัน
                    </label>

                    {recordPurchaseExpense && (
                      <div className="space-y-2 pt-1 border-t border-sky-200">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">
                            เลือกผู้ขาย / ซัพพลายเออร์ (Auto-fill)
                          </label>
                          <select
                            value={purchaseVendorId}
                            onChange={(e) => handlePickPurchaseVendor(e.target.value)}
                            className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800"
                          >
                            <option value="">-- พิมพ์เอง หรือเลือกจากสมุดผู้ติดต่อ --</option>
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
                              ยอดซื้อสินค้าก่อน VAT (บาท)
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              required={recordPurchaseExpense}
                              value={purchaseAmount || ''}
                              onChange={(e) => {
                                const nextAmt = Math.max(0, Number(e.target.value) || 0);
                                setPurchaseAmount(nextAmt);
                                if (purchaseHasVat) {
                                  setPurchaseVatAmount(round2(nextAmt * 0.07));
                                }
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                            />
                          </div>
                          <div className="flex items-end pb-1">
                            <label className="inline-flex items-center gap-2 font-semibold text-sky-900">
                              <input
                                type="checkbox"
                                checked={purchaseHasVat}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setPurchaseHasVat(checked);
                                  if (checked) {
                                    setPurchaseVatAmount(round2(purchaseAmount * 0.07));
                                  }
                                }}
                                className="rounded border-sky-400"
                              />
                              มีใบกำกับภาษีซื้อ (Input VAT 7% — รวมเข้า ภ.พ.30)
                            </label>
                          </div>
                        </div>

                        {purchaseHasVat && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            <div>
                              <label className="block font-semibold text-slate-600 mb-1">
                                ยอดภาษีซื้อ 7% (บาท)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={purchaseVatAmount || ''}
                                onChange={(e) =>
                                  setPurchaseVatAmount(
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
                                placeholder="เช่น TIV-2027-010"
                                value={purchaseTaxInvoiceNo}
                                onChange={(e) => setPurchaseTaxInvoiceNo(e.target.value)}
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
                                value={purchaseVendorName}
                                onChange={(e) => setPurchaseVendorName(e.target.value)}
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
                                value={purchaseVendorTaxId}
                                onChange={(e) => setPurchaseVendorTaxId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                              />
                            </div>
                          </div>
                        )}
                        <div className="text-[11px] text-sky-800">
                          ระบบจะลงหมวด &quot;ซื้อสินค้าเข้าคลัง (Stock Purchase)&quot; ในสมุดบัญชี และส่งภาษีซื้อเข้า ภ.พ.30 ให้อัตโนมัติเมื่อระบุ Input VAT
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                    สิทธิ์ปัจจุบันปรับสต็อกได้เท่านั้น (ไม่สามารถลงบัญชีรายจ่ายพร้อมกัน)
                  </div>
                )
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={adjusting}
                  onClick={() => setStockModalItem(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="px-4 py-2 rounded-lg bg-brand-navy text-white font-semibold disabled:opacity-50"
                >
                  {adjusting ? 'กำลังบันทึก...' : 'บันทึกสต็อก (Audit Trail)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete !== null}
        title="ยืนยันลบสินค้า/บริการ"
        message={
          confirmDelete
            ? `ต้องการลบ "${confirmDelete.name}" (${confirmDelete.item_id}) ใช่หรือไม่?` +
              (confirmDelete.item_type === 'Product' &&
              confirmDelete.current_stock > 0
                ? `\n• สินค้านี้ยังมีสต็อกคงเหลือ ${confirmDelete.current_stock} ${confirmDelete.unit}`
                : '') +
              (deleteDocRefCount > 0
                ? `\n• สินค้า/บริการนี้ถูกใช้ในเอกสารแล้ว ${deleteDocRefCount} ฉบับ`
                : '')
            : ''
        }
        confirmLabel="ลบรายการ"
        variant="danger"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await deleteItem(confirmDelete.item_id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
};
