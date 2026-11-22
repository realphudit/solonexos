import React from 'react';
import {
  Cloud,
  Database,
  Menu,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useSoloNex } from '../../context/SoloNexContext';

export const Topbar: React.FC<{ onToggleMobileMenu: () => void }> = ({
  onToggleMobileMenu,
}) => {
  const {
    storageMode,
    setStorageMode,
    demoCase,
    switchDemoCase,
    authUser,
    isLiveReady,
    resetDemoToSeed,
    dataset,
  } = useSoloNex();

  return (
    <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            aria-label="เปิดเมนูนำทาง"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-base sm:text-lg font-bold text-brand-navy">
                {dataset.settings.shopName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  isLiveReady
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-sky-100 text-sky-800'
                }`}
              >
                {isLiveReady ? (
                  <>
                    <Cloud className="w-3 h-3" /> Live Cloud ({authUser?.email ?? 'UID'})
                  </>
                ) : (
                  <>
                    <Database className="w-3 h-3" /> Demo Mode (LocalStorage)
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              เจ้าของ: {dataset.settings.ownerName || '-'} · เลขผู้เสียภาษี:{' '}
              {dataset.settings.taxId || 'ยังไม่ได้ระบุ'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {storageMode === 'demo' && (
            <>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => void switchDemoCase('caseA')}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition ${
                    demoCase === 'caseA'
                      ? 'bg-brand-navy text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Case A: บริการ (คุณต้น)
                </button>
                <button
                  type="button"
                  onClick={() => void switchDemoCase('caseB')}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition ${
                    demoCase === 'caseB'
                      ? 'bg-brand-navy text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Case B: สินค้า/สต็อก (คุณแพร)
                </button>
              </div>
              <button
                type="button"
                onClick={() => void resetDemoToSeed()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100"
                title="รีเซ็ตข้อมูลจำลองกลับสู่ค่าตั้งต้น"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reset Demo
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              setStorageMode(storageMode === 'demo' ? 'live' : 'demo')
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              storageMode === 'live'
                ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                : 'bg-white text-brand-navy border-brand-navy/30 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {storageMode === 'live'
              ? 'กำลังใช้ Live Firebase (สลับกลับ Demo)'
              : 'เชื่อมต่อ Firebase Spark Live'}
          </button>
        </div>
      </div>
    </header>
  );
};
