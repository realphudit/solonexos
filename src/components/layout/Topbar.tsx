import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  Loader2,
  Menu,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useSoloNex } from '../../context/SoloNexContext';
import { ROLE_LABELS_TH } from '../../domain/rbac';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PwaInstallModal } from '../common/PwaInstallModal';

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
    needsLiveAuth,
    mutating,
    resetDemoToSeed,
    dataset,
    setActivePage,
    activeRole,
    setPreviewRole,
    orgWorkspaceId,
  } = useSoloNex();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  const pwa = usePwaInstall();

  const handleInstallClick = async () => {
    if (pwa.canNativeInstall) {
      const outcome = await pwa.triggerInstall();
      if (outcome === 'accepted') return;
    }
    setPwaModalOpen(true);
  };

  return (
    <>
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
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-heading text-base sm:text-lg font-bold text-brand-navy">
                  {dataset.settings.shopName}
                </h1>
                {isLiveReady ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                    <Cloud className="w-3 h-3" /> Live Cloud ({authUser?.email ?? 'UID'})
                  </span>
                ) : needsLiveAuth ? (
                  <button
                    type="button"
                    onClick={() => setActivePage('settings')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 hover:bg-amber-200"
                  >
                    <AlertTriangle className="w-3 h-3" /> Live (รอเข้าสู่ระบบ — คลิกเพื่อ Sign-In)
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800">
                    <Database className="w-3 h-3" /> Demo Mode (LocalStorage)
                  </span>
                )}
                {mutating && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                    <Loader2 className="w-3 h-3 animate-spin" /> กำลังบันทึก...
                  </span>
                )}
                {activeRole !== 'owner' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 text-indigo-800">
                    สิทธิ์: {ROLE_LABELS_TH[activeRole]}
                    {storageMode === 'demo' && (
                      <button
                        type="button"
                        onClick={() => setPreviewRole('owner')}
                        className="underline hover:text-indigo-950"
                      >
                        (กลับเป็น Owner)
                      </button>
                    )}
                  </span>
                )}
                {orgWorkspaceId && isLiveReady && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200">
                    orgs/{orgWorkspaceId}
                  </span>
                )}
                {pwa.isOffline && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                    <WifiOff className="w-3 h-3" /> ทำงานแบบ Offline (LocalStorage)
                  </span>
                )}
                {pwa.isInstalled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                    <CheckCircle2 className="w-3 h-3" /> ติดตั้งเป็น App แล้ว
                  </span>
                )}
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
                    onClick={() => switchDemoCase('caseA')}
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
                    onClick={() => switchDemoCase('caseB')}
                    className={`px-2.5 py-1.5 rounded-md font-medium transition ${
                      demoCase === 'caseB'
                        ? 'bg-brand-navy text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Case B: สินค้า/สต็อก (คุณแพร)
                  </button>
                  <button
                    type="button"
                    onClick={() => switchDemoCase('myShop')}
                    className={`px-2.5 py-1.5 rounded-md font-medium transition ${
                      demoCase === 'myShop'
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-emerald-800 hover:text-emerald-950'
                    }`}
                    title="พื้นที่ทำงานว่างแยกต่างหากสำหรับกรอกข้อมูลร้านจริงของคุณ (ไม่กระทบ Case A/B)"
                  >
                    ร้านของฉัน (ว่าง)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  title={
                    demoCase === 'myShop'
                      ? 'ล้างข้อมูลในแท็บร้านของฉันให้กลับเป็นค่าว่าง'
                      : 'รีเซ็ตข้อมูลจำลองกลับสู่ค่าตั้งต้น'
                  }
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {demoCase === 'myShop' ? 'ล้างข้อมูลร้านของฉัน' : 'Reset Demo'}
                </button>
              </>
            )}

            {!pwa.isInstalled && (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-emerald text-white hover:bg-emerald-700 shadow-sm transition"
                title="ติดตั้ง SoloNexOS เป็นแอปบนคอมพิวเตอร์หรือมือถือ"
              >
                <Download className="w-3.5 h-3.5" />
                ติดตั้ง App
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setStorageMode(storageMode === 'demo' ? 'live' : 'demo')
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isLiveReady
                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                  : needsLiveAuth
                    ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                    : 'bg-white text-brand-navy border-brand-navy/30 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {storageMode === 'live'
                ? 'สลับกลับ Demo Mode'
                : 'เชื่อมต่อ Firebase Spark Live'}
            </button>
          </div>
        </div>
      </header>

      <ConfirmDialog
        open={confirmResetOpen}
        title={
          demoCase === 'myShop'
            ? 'ยืนยันล้างข้อมูลร้านของฉัน'
            : 'ยืนยันรีเซ็ตข้อมูล Demo'
        }
        message={
          demoCase === 'myShop'
            ? 'ข้อมูลทั้งหมดในแท็บ "ร้านของฉัน (ว่าง)" จะถูกล้างกลับเป็นร้านเปล่า เพื่อเริ่มต้นกรอกข้อมูลใหม่ (ข้อมูลตัวอย่าง Case A และ Case B จะไม่ถูกกระทบ) แนะนำให้สำรองไฟล์ .json ที่หน้า CSV Bridge ก่อนล้าง — ต้องการดำเนินการต่อหรือไม่?'
            : `ข้อมูลที่คุณแก้ไขหรือสร้างไว้ใน ${
                demoCase === 'caseA'
                  ? 'Demo Case A (KKN Solo Studio)'
                  : 'Demo Case B (Isan Craft & Snack)'
              } จะถูกรีเซ็ตกลับเป็นข้อมูลตั้งต้นตรงตามคู่มือ ต้องการดำเนินการต่อหรือไม่?`
        }
        confirmLabel={
          demoCase === 'myShop' ? 'ล้างข้อมูลเป็นค่าว่าง' : 'รีเซ็ตกลับค่าเริ่มต้น'
        }
        variant="danger"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={async () => {
          setConfirmResetOpen(false);
          await resetDemoToSeed();
        }}
      />

      <PwaInstallModal
        open={pwaModalOpen}
        isIos={pwa.isIos}
        isFileProtocol={pwa.isFileProtocol}
        canNativeInstall={pwa.canNativeInstall}
        onTriggerNativeInstall={() => void handleInstallClick()}
        onClose={() => setPwaModalOpen(false)}
      />
    </>
  );
};
