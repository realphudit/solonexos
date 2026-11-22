import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import {
  CUSTOMERS_HEADERS,
  ITEMS_HEADERS,
  LEDGER_HEADERS,
  exportCustomersCsv,
  exportItemsCsv,
  exportLedgerCsv,
  parseCustomersCsv,
  parseItemsCsv,
  parseLedgerCsv,
} from '../domain/csvBridge';
import type { Customer, Item, LedgerEntry } from '../types/solonexos';

type CsvEntity = 'customers' | 'items' | 'ledger';

function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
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
  const { dataset, importCustomers, importItems, importLedger } = useSoloNex();
  const [targetType, setTargetType] = useState<CsvEntity>('customers');
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedCustomers, setParsedCustomers] = useState<Customer[] | null>(null);
  const [parsedItems, setParsedItems] = useState<Item[] | null>(null);
  const [parsedLedger, setParsedLedger] = useState<LedgerEntry[] | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [importing, setImporting] = useState(false);

  const resetPreview = () => {
    setParseError(null);
    setParsedCustomers(null);
    setParsedItems(null);
    setParsedLedger(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
    if (readyCount === 0) return;
    setImporting(true);
    try {
      if (targetType === 'customers' && parsedCustomers) {
        await importCustomers(parsedCustomers);
      } else if (targetType === 'items' && parsedItems) {
        await importItems(parsedItems);
      } else if (targetType === 'ledger' && parsedLedger) {
        await importLedger(parsedLedger);
      }
      resetPreview();
      setSelectedFileName('');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading text-xl font-bold text-slate-900">
          1-Click CSV Bridge (เชื่อม Google Sheets ↔ SoloNexOS)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          ส่งออกและนำเข้าข้อมูลมาตรฐาน 8 / 8 / 11 คอลัมน์ เข้ารหัส UTF-8 with BOM เปิดใน Excel ภาษาไทยไม่เพี้ยน 100%
        </p>
      </div>

      {/* Export Cards */}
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
              downloadCsvFile(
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
              downloadCsvFile(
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
              downloadCsvFile(
                'solonexos_ledger.csv',
                exportLedgerCsv(dataset.ledger),
              )
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export สมุดบัญชี ({dataset.ledger.length} แถว)
          </button>
        </div>
      </section>

      {/* Import Section */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h3 className="font-heading font-bold text-base text-brand-navy">
          นำเข้าข้อมูลจากไฟล์ CSV เข้าสู่ระบบ (Batch Upsert)
        </h3>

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
          </div>
        )}
      </section>
    </div>
  );
};
