import React from 'react';
import { Download, MonitorSmartphone, Share, Usb, X } from 'lucide-react';

interface PwaInstallModalProps {
  open: boolean;
  isIos: boolean;
  isFileProtocol: boolean;
  canNativeInstall: boolean;
  onTriggerNativeInstall: () => void;
  onClose: () => void;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({
  open,
  isIos,
  isFileProtocol,
  canNativeInstall,
  onTriggerNativeInstall,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-6 space-y-4 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-navy text-white flex items-center justify-center">
              <MonitorSmartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-brand-navy">
                ติดตั้ง SoloNexOS เป็นแอป (PWA Offline 100%)
              </h3>
              <p className="text-[11px] text-slate-500">
                ใช้งานเป็นไอคอนบน Desktop / มือถือ พร้อมทำงาน Offline ใน Demo Mode ได้ตลอดเวลา
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
            aria-label="ปิดหน้าต่างติดตั้ง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {canNativeInstall && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
            <div className="text-emerald-900">
              <div className="font-bold">เบราว์เซอร์ของคุณพร้อมติดตั้งทันที!</div>
              <div className="text-[11px]">
                กดปุ่มด้านขวาเพื่อสร้างไอคอน SoloNexOS บนหน้าจอโดยไม่ต้องผ่านสโตร์
              </div>
            </div>
            <button
              type="button"
              onClick={onTriggerNativeInstall}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-emerald text-white font-semibold hover:bg-emerald-700 shrink-0"
            >
              <Download className="w-4 h-4" /> ติดตั้งทันที
            </button>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-bold text-slate-800">
              1. คอมพิวเตอร์ (Chrome / Microsoft Edge บน Windows &amp; Mac)
            </div>
            <p className="text-slate-600 leading-relaxed">
              มองหาไอคอน <strong>รูปหน้าจอมีลูกศรชี้ลง (Install SoloNexOS)</strong> ที่มุมขวาของแถบ Address Bar ด้านบน หรือกดเมนู{' '}
              <code className="font-mono bg-white px-1 rounded border">⋮</code> →{' '}
              <strong>Cast, save, and share → Install page as app</strong> จากนั้นจะได้ไอคอน SoloNexOS บนหน้า Desktop ทันที
            </p>
          </div>

          <div
            className={`p-3 rounded-xl border space-y-1 ${
              isIos
                ? 'bg-sky-50 border-sky-300'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <Share className="w-3.5 h-3.5 text-sky-700" />
              2. มือถือ iPhone / iPad (Safari) &amp; Android (Chrome)
            </div>
            <p className="text-slate-600 leading-relaxed">
              • <strong>iOS (Safari):</strong> กดปุ่ม <strong>แชร์ (Share)</strong> ด้านล่าง → เลื่อนลงแล้วเลือก{' '}
              <strong>&quot;เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)&quot;</strong>
              <br />• <strong>Android (Chrome):</strong> กดเมนู <code className="font-mono bg-white px-1 rounded border">⋮</code> มุมขวาบน → เลือก{' '}
              <strong>&quot;ติดตั้งแอป (Install app)&quot;</strong>
            </p>
          </div>

          <div
            className={`p-3 rounded-xl border space-y-1 ${
              isFileProtocol
                ? 'bg-amber-50 border-amber-300'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <Usb className="w-3.5 h-3.5 text-amber-700" />
              3. กรณีเปิดจากไฟล์ Offline USB (file://)
            </div>
            <p className="text-slate-600 leading-relaxed">
              {isFileProtocol
                ? 'ขณะนี้คุณกำลังเปิด SoloNexOS จากไฟล์ในเครื่อง/USB โดยตรง — สามารถใช้งาน Demo Mode (LocalStorage), PromptPay QR, ศูนย์ภาษี และ Export CSV/PDF ได้ครบ 100% แม้ไม่มีอินเทอร์เน็ต'
                : 'หากต้องการนำไปเปิดโดยไม่ง้ออินเทอร์เน็ตหรือแจกใน USB ให้เปิดไฟล์ index.html จากชุด Offline USB Kit (หรือรัน Start_SoloNexOS_LocalServer.bat) ได้ทันทีครับ'}
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark"
          >
            เข้าใจแล้ว
          </button>
        </div>
      </div>
    </div>
  );
};
