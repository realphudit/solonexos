import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  Upload,
} from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import {
  CUSTOMERS_HEADERS,
  DOCUMENTS_HEADERS,
  ITEMS_HEADERS,
  LEDGER_HEADERS,
  STOCK_LEDGER_HEADERS,
  exportCustomersCsv,
  exportDocumentsCsv,
  exportItemsCsv,
  exportLedgerCsv,
  exportStockLedgerCsv,
  parseCustomersCsv,
  parseItemsCsv,
  parseLedgerCsv,
} from '../domain/csvBridge';
import {
  buildErpNextImportBundle,
  createErpNextZipBytes,
  defaultErpNextConfig,
} from '../domain/erpnextExporter';
import { formatThb } from '../domain/formatters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import type { Customer, Item, LedgerEntry } from '../types/solonexos';

type CsvEntity = 'customers' | 'items' | 'ledger';

function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/csv;charset=utf-8;',
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadBinaryFile(filename: string, bytes: Uint8Array): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const CsvBridgePage: React.FC = () => {
  const {
    dataset,
    importCustomers,
    importItems,
    importLedger,
    exportSnapshotJson,
    restoreSnapshotJson,
    storageMode,
    demoCase,
  } = useSoloNex();
  const [targetType, setTargetType] = useState<CsvEntity>('customers');
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedCustomers, setParsedCustomers] = useState<Customer[] | null>(
    null,
  );
  const [parsedItems, setParsedItems] = useState<Item[] | null>(null);
  const [parsedLedger, setParsedLedger] = useState<LedgerEntry[] | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [pendingSnapshotRaw, setPendingSnapshotRaw] = useState<string | null>(null);
  const [pendingSnapshotName, setPendingSnapshotName] = useState<string>('');

  const handleSnapshotFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setPendingSnapshotName(file.name);
    setPendingSnapshotRaw(text);
  };

  // ERPNext v15 Exporter Configuration
  const [erpCfg, setErpCfg] = useState(() => defaultErpNextConfig(dataset));
  useEffect(() => {
    setErpCfg(defaultErpNextConfig(dataset));
  }, [dataset.settings.shopName, dataset.settings.demoAsOfDate]);

  const erpBundle = useMemo(
    () => buildErpNextImportBundle(dataset, erpCfg),
    [dataset, erpCfg],
  );

  const resetPreview = () => {
    setParseError(null);
    setParsedCustomers(null);
    setParsedItems(null);
    setParsedLedger(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    resetPreview();
    if (!file) return;
    setSelectedFileName(file.name);

    try {
      const text = await file.text();
      if (targetType === 'customers') {
        setParsedCustomers(parseCustomersCsv(text));
      } else if (targetType === 'items') {
        setParsedItems(parseItemsCsv(text));
      } else {
        setParsedLedger(parseLedgerCsv(text));
      }
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ CSV ได้',
      );
    }
  };

  const readyCount =
    targetType === 'customers'
      ? parsedCustomers?.length ?? 0
      : targetType === 'items'
        ? parsedItems?.length ?? 0
        : parsedLedger?.length ?? 0;

  const handleConfirmImport = async () => {
    if (readyCount === 0 || importing) return;
    setImporting(true);
    try {
      let count: number | null = null;
      if (targetType === 'customers' && parsedCustomers) {
        count = await importCustomers(parsedCustomers);
      } else if (targetType === 'items' && parsedItems) {
        count = await importItems(parsedItems);
      } else if (targetType === 'ledger' && parsedLedger) {
        count = await importLedger(parsedLedger);
      }
      if (count !== null) {
        resetPreview();
        setSelectedFileName('');
      }
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadErpZip = () => {
    const zipBytes = createErpNextZipBytes(erpBundle);
    const slug = erpCfg.companyAbbr.toLowerCase() || 'solonexos';
    downloadBinaryFile(
      `${slug}_erpnext_v15_${erpCfg.mode}_${erpCfg.cutoverDate}.zip`,
      zipBytes,
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-xl font-bold text-slate-900">
          1-Click CSV Bridge &amp; ERPNext v15 Migration Exporter
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          ส่งออกข้อมูลครบ 5 ตารางให้นักบัญชี (UTF-8 with BOM เปิดใน Excel ไทยไม่เพี้ยน) และสร้างชุดไฟล์นำเข้า ERPNext v15 เมื่อธุรกิจเติบโต
        </p>
      </div>

      {/* 5-Table Export Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
          <div className="flex items-center gap-2 font-heading font-bold text-sm text-brand-navy">
            <FileSpreadsheet className="w-4 h-4 text-brand-emerald" />
            customers.csv (8 คอลัมน์)
          </div>
          <p className="text-[11px] font-mono text-slate-500 break-words">
            {CUSTOMERS_HEADERS.join(', ')}
          </p>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'solonexos_customers.csv',
                exportCustomersCsv(dataset.customers),
              )
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export ลูกค้า ({dataset.customers.length} แถว)
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
          <div className="flex items-center gap-2 font-heading font-bold text-sm text-brand-navy">
            <FileSpreadsheet className="w-4 h-4 text-brand-emerald" />
            items.csv (8 คอลัมน์)
          </div>
          <p className="text-[11px] font-mono text-slate-500 break-words">
            {ITEMS_HEADERS.join(', ')}
          </p>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'solonexos_items.csv',
                exportItemsCsv(dataset.items),
              )
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export สินค้า/บริการ ({dataset.items.length} แถว)
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
          <div className="flex items-center gap-2 font-heading font-bold text-sm text-brand-navy">
            <FileSpreadsheet className="w-4 h-4 text-brand-emerald" />
            ledger.csv (11 คอลัมน์)
          </div>
          <p className="text-[11px] font-mono text-slate-500 break-words">
            {LEDGER_HEADERS.join(', ')}
          </p>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'solonexos_ledger.csv',
                exportLedgerCsv(dataset.ledger),
              )
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export สมุดบัญชี ({dataset.ledger.length} แถว)
          </button>
        </div>

        {/* Full Accountant Export: documents.csv + stock_ledger.csv */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2 md:col-span-3 lg:col-span-1">
          <div className="flex items-center gap-2 font-heading font-bold text-sm text-brand-navy">
            <FileSpreadsheet className="w-4 h-4 text-sky-600" />
            documents.csv ({DOCUMENTS_HEADERS.length} คอลัมน์)
          </div>
          <p className="text-[11px] text-slate-500">
            รวม QT / INV / CN, มัดจำ (paid_amount), WHT, ค่า GP/ขนส่ง/แอด และสถานะเอกสารทั้งหมดสำหรับนักบัญชี
          </p>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'solonexos_documents.csv',
                exportDocumentsCsv(dataset.documents),
              )
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-900 border border-sky-200"
          >
            <Download className="w-3.5 h-3.5" /> Export เอกสารทั้งหมด ({dataset.documents.length} ฉบับ)
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2 md:col-span-3 lg:col-span-2">
          <div className="flex items-center gap-2 font-heading font-bold text-sm text-brand-navy">
            <FileSpreadsheet className="w-4 h-4 text-sky-600" />
            stock_ledger.csv ({STOCK_LEDGER_HEADERS.length} คอลัมน์ — Stock Card Audit Trail)
          </div>
          <p className="text-[11px] font-mono text-slate-500 break-words">
            {STOCK_LEDGER_HEADERS.join(', ')}
          </p>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'solonexos_stock_ledger.csv',
                exportStockLedgerCsv(dataset.stockLedger),
              )
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-900 border border-sky-200"
          >
            <Download className="w-3.5 h-3.5" /> Export ประวัติสต็อก Stock Card ({dataset.stockLedger.length} รายการ)
          </button>
        </div>
      </section>

      {/* Import Section */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h3 className="font-heading font-bold text-base text-brand-navy">
          นำเข้าข้อมูลจากไฟล์ CSV เข้าสู่ระบบ (Batch Upsert)
        </h3>

        {targetType === 'items' && (
          <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <span>
              ปลอดภัยต่อสต็อก: เมื่อนำเข้า <code className="font-mono">items.csv</code> สำหรับ SKU ที่มีอยู่แล้ว ระบบจะอัปเดตราคาขาย/ต้นทุน/จุดสั่งซื้อ โดย<strong>คงสต็อกคงเหลือ (current_stock) เดิมไว้ไม่ให้ถูกเขียนทับ</strong>
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-3 items-center text-xs">
          <label className="font-semibold text-slate-600">เลือกตารางปลายทาง:</label>
          <select
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value as CsvEntity);
              resetPreview();
              setSelectedFileName('');
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 font-semibold"
          >
            <option value="customers">customers (8 คอลัมน์)</option>
            <option value="items">items (8 คอลัมน์)</option>
            <option value="ledger">ledger (11 คอลัมน์)</option>
          </select>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-navy text-white font-semibold cursor-pointer hover:bg-brand-navy-dark">
            <Upload className="w-4 h-4" />
            <span>เลือกไฟล์ .csv เพื่อตรวจสอบ</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </label>
          {selectedFileName && (
            <span className="font-mono text-slate-600">{selectedFileName}</span>
          )}
        </div>

        {parseError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {readyCount > 0 && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-brand-emerald" />
                ตรวจสอบหัวคอลัมน์และชนิดข้อมูลผ่านแล้ว! พร้อมนำเข้า {readyCount} รายการ
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleConfirmImport()}
                className="px-4 py-2 rounded-lg bg-brand-emerald text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {importing
                  ? 'กำลังนำเข้า...'
                  : `ยืนยันนำเข้า ${readyCount} รายการ`}
              </button>
            </div>

            <div className="bg-white rounded-lg border border-emerald-200 overflow-x-auto text-[11px]">
              <table className="w-full">
                <thead>
                  <tr className="bg-emerald-100/60 text-emerald-950 border-b border-emerald-200">
                    <th className="p-2 text-left">รหัส</th>
                    <th className="p-2 text-left">รายการ</th>
                    <th className="p-2 text-left">ประเภท</th>
                    <th className="p-2 text-right">รายละเอียด / ยอดเงิน</th>
                  </tr>
                </thead>
                <tbody>
                  {targetType === 'customers' &&
                    parsedCustomers?.slice(0, 5).map((c) => (
                      <tr key={c.customer_id} className="border-b border-slate-100">
                        <td className="p-2 font-mono">{c.customer_id}</td>
                        <td className="p-2">{c.name}</td>
                        <td className="p-2">{c.customer_type}</td>
                        <td className="p-2 text-right">{c.province || '-'}</td>
                      </tr>
                    ))}
                  {targetType === 'items' &&
                    parsedItems?.slice(0, 5).map((it) => (
                      <tr key={it.item_id} className="border-b border-slate-100">
                        <td className="p-2 font-mono">{it.item_id}</td>
                        <td className="p-2">{it.name}</td>
                        <td className="p-2">{it.item_type}</td>
                        <td className="p-2 text-right">
                          ขาย ฿{formatThb(it.selling_price, 0)} (ต้นทุน ฿
                          {formatThb(it.cost_price, 0)})
                        </td>
                      </tr>
                    ))}
                  {targetType === 'ledger' &&
                    parsedLedger?.slice(0, 5).map((l) => (
                      <tr key={l.entry_id} className="border-b border-slate-100">
                        <td className="p-2 font-mono">{l.entry_id}</td>
                        <td className="p-2">{l.description || l.category}</td>
                        <td className="p-2">{l.type}</td>
                        <td className="p-2 text-right">
                          ฿{formatThb(l.amount)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {readyCount > 5 && (
                <div className="p-2 text-center text-slate-500">
                  ...และอีก {readyCount - 5} รายการ
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ERPNext v15 Migration Exporter */}
      <section className="bg-white rounded-xl border border-indigo-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-indigo-700" />
            <div>
              <h3 className="font-heading font-bold text-base text-brand-navy">
                ERPNext v15 Migration Bundle (Scale-Up เมื่อธุรกิจโต)
              </h3>
              <p className="text-xs text-slate-500">
                แปลงข้อมูล SoloNexOS เป็นชุดไฟล์ ERPNext v15 Data Import (raw fieldname + child tables + Stock Reconciliation + Balanced Double-Entry)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadErpZip}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-semibold hover:bg-indigo-800 shadow-sm"
          >
            <Archive className="w-4 h-4" />
            ดาวน์โหลด ERPNext v15 Bundle (.zip)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs bg-indigo-50/50 p-3 rounded-xl border border-indigo-100">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              ชื่อ Company ใน ERPNext
            </label>
            <input
              type="text"
              value={erpCfg.company}
              onChange={(e) => setErpCfg({ ...erpCfg, company: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              Company Abbr
            </label>
            <input
              type="text"
              value={erpCfg.companyAbbr}
              onChange={(e) => {
                const abbr = e.target.value.toUpperCase() || 'SOLO';
                setErpCfg({
                  ...erpCfg,
                  companyAbbr: abbr,
                  defaultWarehouse: `Stores - ${abbr}`,
                  costCenter: `Main - ${abbr}`,
                  receivableAccount: `Debtors - ${abbr}`,
                  incomeAccount: `Sales - ${abbr}`,
                  cashBankAccount: `Bank Account - ${abbr}`,
                  whtReceivableAccount: `Prepaid WHT Receivable - ${abbr}`,
                  openingEquityAccount: `Temporary Opening - ${abbr}`,
                  defaultExpenseAccount: `Administrative Expenses - ${abbr}`,
                });
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono uppercase"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              โหมดการย้ายข้อมูล
            </label>
            <select
              value={erpCfg.mode}
              onChange={(e) =>
                setErpCfg({
                  ...erpCfg,
                  mode: e.target.value as 'cutover' | 'replay',
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold"
            >
              <option value="cutover">Cutover Opening Balances (แนะนำ)</option>
              <option value="replay">Full Historical Replay (ย้อนหลังทุกบิล)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              Cutover Date
            </label>
            <input
              type="date"
              value={erpCfg.cutoverDate}
              onChange={(e) =>
                setErpCfg({ ...erpCfg, cutoverDate: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="p-2.5 text-left">ลำดับ / ชื่อไฟล์</th>
                <th className="p-2.5 text-left">ERPNext v15 DocType</th>
                <th className="p-2.5 text-center">Submit After Import</th>
                <th className="p-2.5 text-right">จำนวนรายการ</th>
                <th className="p-2.5 text-right">ดาวน์โหลดเดี่ยว</th>
              </tr>
            </thead>
            <tbody>
              {erpBundle.map((file) => (
                <tr key={file.filename} className="border-b border-slate-100">
                  <td className="p-2.5 font-mono font-semibold text-brand-navy">
                    {file.filename}
                  </td>
                  <td className="p-2.5">{file.doctype}</td>
                  <td className="p-2.5 text-center">
                    {file.submitAfterImport ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold text-[11px]">
                        Yes
                      </span>
                    ) : (
                      <span className="text-slate-400">No</span>
                    )}
                  </td>
                  <td className="p-2.5 text-right font-semibold">
                    {file.rowCount}
                  </td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          file.filename,
                          file.csv,
                          file.filename.endsWith('.txt')
                            ? 'text/plain;charset=utf-8;'
                            : 'text/csv;charset=utf-8;',
                        )
                      }
                      className="text-indigo-700 hover:underline font-semibold"
                    >
                      ดาวน์โหลด
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Full JSON Snapshot Backup / Restore */}
      <section className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Archive className="w-5 h-5 text-emerald-700" />
            <div>
              <h3 className="font-heading font-bold text-base text-brand-navy">
                สำรอง &amp; กู้คืนข้อมูลทั้งระบบ (JSON Snapshot Backup / Restore)
              </h3>
              <p className="text-xs text-slate-500">
                บันทึกการตั้งค่าร้าน, ลูกค้า, สินค้า, เอกสาร QT/INV/CN, สมุดบัญชี และประวัติสต็อกทั้งหมดเป็นไฟล์เดียว ({' '}
                <code className="font-mono">
                  {storageMode === 'live'
                    ? 'Firebase Live'
                    : demoCase === 'myShop'
                      ? 'ร้านของฉัน (ว่าง)'
                      : demoCase === 'caseB'
                        ? 'Case B'
                        : 'Case A'}
                </code>{' '}
                ) เพื่อย้ายเครื่องหรือเก็บสำรองก่อนรีเซ็ต
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportSnapshotJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              ดาวน์โหลดไฟล์สำรอง (.json)
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-700 text-emerald-800 bg-emerald-50 text-xs font-semibold cursor-pointer hover:bg-emerald-100 transition">
              <Upload className="w-4 h-4" />
              <span>กู้คืนจากไฟล์สำรอง (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleSnapshotFileChange(e)}
                className="hidden"
              />
            </label>
          </div>
        </div>
        <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2">
          <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>
            แนะนำสำหรับ Day 3: เมื่อทดลองสร้างข้อมูลในแท็บ <strong>&ldquo;ร้านของฉัน (ว่าง)&rdquo;</strong> แล้วให้กดดาวน์โหลดไฟล์สำรอง <code className="font-mono">.json</code> เก็บไว้เสมอ เพื่อให้เปิดต่อบนเครื่องอื่นหรือส่งให้ทีมผู้เชี่ยวชาญนำขึ้นระบบ Cloud ได้ในช่วง Consulting
          </span>
        </div>
      </section>

      <ConfirmDialog
        open={pendingSnapshotRaw !== null}
        title="ยืนยันกู้คืนข้อมูลจากไฟล์สำรอง JSON"
        message={`กำลังจะแทนที่ข้อมูลทั้งหมดในพื้นที่ทำงานปัจจุบันด้วยไฟล์ "${pendingSnapshotName}" — ต้องการดำเนินการต่อหรือไม่?`}
        confirmLabel="กู้คืนข้อมูลทันที"
        variant="danger"
        onCancel={() => {
          setPendingSnapshotRaw(null);
          setPendingSnapshotName('');
        }}
        onConfirm={async () => {
          const raw = pendingSnapshotRaw;
          setPendingSnapshotRaw(null);
          setPendingSnapshotName('');
          if (raw) {
            await restoreSnapshotJson(raw);
          }
        }}
      />
    </div>
  );
};
