import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Save,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { PwaInstallModal } from '../components/common/PwaInstallModal';
import { PromptPayQrCard } from '../components/common/PromptPayQrCard';
import { usePwaInstall } from '../hooks/usePwaInstall';
import {
  ALL_PERMISSIONS,
  PERMISSION_LABELS_TH,
  ROLE_DESCRIPTIONS_TH,
  ROLE_LABELS_TH,
  hasPermission,
} from '../domain/rbac';
import {
  getActiveFirebaseConfig,
  type FirebaseWebConfig,
} from '../services/firebaseClient';
import type {
  BusinessMode,
  DemoCaseKey,
  ShopSettings,
  WorkspaceMember,
  WorkspaceRole,
} from '../types/solonexos';

const EMPTY_FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  messagingSenderId: '',
  appId: '',
};

function extractFirebaseConfigFromSnippet(raw: string): FirebaseWebConfig | null {
  const grab = (key: string): string => {
    const regex = new RegExp(`${key}\\s*[:=]\\s*["']([^"']+)["']`);
    return regex.exec(raw)?.[1]?.trim() ?? '';
  };
  const apiKey = grab('apiKey');
  const authDomain = grab('authDomain');
  const projectId = grab('projectId');
  const messagingSenderId = grab('messagingSenderId');
  const appId = grab('appId');
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, messagingSenderId, appId };
}

export const SettingsPage: React.FC = () => {
  const {
    dataset,
    saveSettings,
    authUser,
    storageMode,
    setStorageMode,
    firebaseConfigVersion,
    saveFirebaseWebConfig,
    resetFirebaseWebConfig,
    signInEmail,
    signUpEmail,
    signInGoogle,
    signOutUser,
    seedLiveCloudFromCase,
    notify,
    activeRole,
    setPreviewRole,
    orgWorkspaceId,
    setOrgWorkspaceId,
  } = useSoloNex();

  const [form, setForm] = useState<ShopSettings>(dataset.settings);
  useEffect(() => {
    setForm(dataset.settings);
  }, [dataset.settings]);

  const activeCfg = getActiveFirebaseConfig();
  const [fbConfig, setFbConfig] = useState<FirebaseWebConfig>(
    () => activeCfg.config ?? { ...EMPTY_FIREBASE_CONFIG },
  );
  const [snippetInput, setSnippetInput] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [savingShop, setSavingShop] = useState(false);
  const [busyAuth, setBusyAuth] = useState(false);
  const [confirmSeedCase, setConfirmSeedCase] = useState<DemoCaseKey | null>(
    null,
  );
  const [confirmExitTraining, setConfirmExitTraining] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<WorkspaceRole>('staff');
  const [newMemberUid, setNewMemberUid] = useState('');
  const [orgIdInput, setOrgIdInput] = useState(orgWorkspaceId);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  const pwa = usePwaInstall();

  const handleInstallPwa = async () => {
    if (pwa.canNativeInstall) {
      const outcome = await pwa.triggerInstall();
      if (outcome === 'accepted') return;
    }
    setPwaModalOpen(true);
  };

  useEffect(() => {
    setOrgIdInput(orgWorkspaceId);
  }, [orgWorkspaceId]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingShop) return;
    setSavingShop(true);
    try {
      await saveSettings(form);
    } finally {
      setSavingShop(false);
    }
  };

  const handleParseSnippet = () => {
    const extracted = extractFirebaseConfigFromSnippet(snippetInput);
    if (!extracted) {
      notify(
        'error',
        'ไม่พบค่า apiKey / authDomain / projectId / appId ในโค้ดที่วาง กรุณาวาง firebaseConfig จาก Firebase Console',
      );
      return;
    }
    if (saveFirebaseWebConfig(extracted)) {
      setFbConfig(extracted);
      setSnippetInput('');
    }
  };

  const handleSaveConfigFields = (e: React.FormEvent) => {
    e.preventDefault();
    saveFirebaseWebConfig(fbConfig);
  };

  const handleResetConfig = () => {
    resetFirebaseWebConfig();
    setFbConfig({ ...EMPTY_FIREBASE_CONFIG });
  };

  const handleAuthAction = async (mode: 'signin' | 'signup') => {
    if (busyAuth) return;
    setBusyAuth(true);
    try {
      if (mode === 'signin') {
        await signInEmail(email, password);
      } else {
        await signUpEmail(email, password);
      }
    } finally {
      setBusyAuth(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (busyAuth) return;
    setBusyAuth(true);
    try {
      await signInGoogle();
    } finally {
      setBusyAuth(false);
    }
  };

  const handleConfirmSeedCloud = async () => {
    if (!confirmSeedCase || busyAuth) return;
    setBusyAuth(true);
    try {
      await seedLiveCloudFromCase(confirmSeedCase);
      setConfirmSeedCase(null);
    } finally {
      setBusyAuth(false);
    }
  };

  const handleConfirmExitTraining = async () => {
    if (busyAuth) return;
    setBusyAuth(true);
    try {
      await saveSettings({ ...dataset.settings, isTrainingMode: false });
      setConfirmExitTraining(false);
    } finally {
      setBusyAuth(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-xl font-bold text-slate-900">
          ตั้งค่าธุรกิจ &amp; เชื่อมต่อ Firebase Spark Plan (ฟรี 100%)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          ปรับโหมดธุรกิจ (Service / Retail), ข้อมูลหัวบิล และตั้งค่า Cloud Firestore + Auth โดยไม่ต้องใช้บัตรเครดิต
        </p>
      </div>

      {/* PWA Install & Offline Card */}
      <section className="bg-gradient-to-r from-brand-navy/5 to-emerald-50 rounded-xl border border-brand-navy/20 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-navy text-white flex items-center justify-center shrink-0">
            <MonitorSmartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="font-heading font-bold text-sm text-brand-navy flex flex-wrap items-center gap-2">
              ติดตั้ง SoloNexOS เป็นแอปบนคอมพิวเตอร์ / มือถือ (PWA Offline)
              {pwa.isInstalled && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
                  <CheckCircle2 className="w-3 h-3" /> ติดตั้งเป็น App แล้ว
                </span>
              )}
              {pwa.isOffline && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px]">
                  <WifiOff className="w-3 h-3" /> Offline Mode
                </span>
              )}
            </div>
            <p className="text-slate-600 mt-0.5">
              เปิดใช้งานจากไอคอนหน้า Desktop/มือถือได้ใน 1 คลิก ไม่ต้องผ่านสโตร์ ทำงานบน LocalStorage ได้แม้ไม่มีอินเทอร์เน็ต
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleInstallPwa()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-emerald text-white font-semibold hover:bg-emerald-700 shrink-0 shadow-sm"
        >
          <Download className="w-4 h-4" />
          {pwa.isInstalled ? 'ดูสถานะ / วิธีติดตั้งบนเครื่องอื่น' : 'ติดตั้ง App / ดูวิธีติดตั้ง'}
        </button>
      </section>

      <PwaInstallModal
        open={pwaModalOpen}
        isIos={pwa.isIos}
        isFileProtocol={pwa.isFileProtocol}
        canNativeInstall={pwa.canNativeInstall}
        onTriggerNativeInstall={() => void handleInstallPwa()}
        onClose={() => setPwaModalOpen(false)}
      />

      {/* Shop Profile Form */}
      <form
        onSubmit={handleSaveShop}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 text-xs"
      >
        <h3 className="font-heading text-base font-bold text-brand-navy">
          1. ข้อมูลร้านค้าและโหมดการทำงาน (settings/profile)
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              ชื่อร้าน / กิจการ
            </label>
            <input
              type="text"
              required
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              ชื่อผู้ประกอบการ / เจ้าของ
            </label>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              โหมดธุรกิจ (Mode-Aware UI)
            </label>
            <select
              value={form.businessMode}
              onChange={(e) =>
                setForm({
                  ...form,
                  businessMode: e.target.value as BusinessMode,
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
            >
              <option value="service">Service (งานบริการ / ฟรีแลนซ์ — เน้น WHT &amp; AR)</option>
              <option value="retail">Retail (ขายสินค้าออนไลน์ — คุมสต็อก &amp; GP/Ads)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              เลขประจำตัวผู้เสียภาษี 13 หลัก
            </label>
            <input
              type="text"
              value={form.taxId}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              รหัสสาขา (00000 = สำนักงานใหญ่)
            </label>
            <input
              type="text"
              placeholder="00000"
              value={form.branchCode ?? '00000'}
              onChange={(e) => setForm({ ...form, branchCode: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              เบอร์โทรศัพท์บนหัวเอกสาร
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              อัตรา WHT เริ่มต้นสำหรับลูกค้า B2B
            </label>
            <select
              value={String(form.defaultWhtRate)}
              onChange={(e) =>
                setForm({ ...form, defaultWhtRate: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="0.03">3% (ค่าบริการ/จ้างทำของ)</option>
              <option value="0.02">2% (ค่าโฆษณา)</option>
              <option value="0.01">1% (ค่าขนส่ง)</option>
              <option value="0">0% (ค้าปลีก/ไม่มี WHT)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-600 mb-1">
            ที่อยู่สำหรับแสดงบนใบเสนอราคา / ใบแจ้งหนี้
          </label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>

        {/* Bank & PromptPay Settings with Live QR Preview */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap gap-4 items-center justify-between">
          <div className="flex-1 min-w-[260px] space-y-3">
            <div className="font-bold text-brand-navy text-xs">
              ข้อมูลบัญชีรับเงิน &amp; PromptPay QR (แสดงอัตโนมัติบนใบแจ้งหนี้ A4 PDF)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ชื่อธนาคาร
                </label>
                <input
                  type="text"
                  placeholder="เช่น ธนาคารกสิกรไทย (KBank)"
                  value={form.bankName ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, bankName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  เลขที่บัญชี
                </label>
                <input
                  type="text"
                  placeholder="เช่น 043-8-12345-6"
                  value={form.bankAccountNo ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, bankAccountNo: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ชื่อบัญชี
                </label>
                <input
                  type="text"
                  placeholder="ชื่อบัญชีผู้รับเงิน"
                  value={form.bankAccountName ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, bankAccountName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  PromptPay ID (มือถือ 10 หลัก / เลขภาษี 13 หลัก)
                </label>
                <input
                  type="text"
                  placeholder="เช่น 081-234-5678 หรือ 1409900123456"
                  value={form.promptPayId ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, promptPayId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
                />
              </div>
            </div>
          </div>

          {form.promptPayId?.trim() && (
            <div className="shrink-0">
              <PromptPayQrCard promptPayId={form.promptPayId} sizePx={104} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-col gap-2">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.vatRegistered}
                onChange={(e) =>
                  setForm({ ...form, vatRegistered: e.target.checked })
                }
                className="rounded border-slate-300"
              />
              จดทะเบียนภาษีมูลค่าเพิ่ม (VAT 7%) แล้ว
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(form.enableOutboundWht)}
                onChange={(e) =>
                  setForm({ ...form, enableOutboundWht: e.target.checked })
                }
                className="rounded border-slate-300"
              />
              เปิดระบบหักภาษี ณ ที่จ่ายขาจ่าย &amp; ออกใบ 50 ทวิ (จ้าง Outsource / เข้าระบบนิติบุคคล)
            </label>
          </div>

          <button
            type="submit"
            disabled={savingShop}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-emerald text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingShop ? 'กำลังบันทึก...' : 'บันทึกข้อมูลร้านค้า'}
          </button>
        </div>

        {form.vatRegistered && (
          <div className="p-3 rounded-lg bg-sky-50 border border-sky-300 text-sky-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <span>
              <strong>โหมดผู้ประกอบการจดทะเบียน VAT 7% เปิดใช้งานอยู่:</strong> คุณสามารถเลือกคิด VAT 7% (แยกนอก) ในหน้าสร้างใบเสนอราคา/ใบแจ้งหนี้ บันทึก Input VAT รายจ่าย และสร้างรายงาน ภ.พ.30 / e-Tax Summary JSON ได้ที่หน้า <strong>ศูนย์ภาษี &amp; e-Tax Bridge</strong> (หมายเหตุ: เอกสาร PDF/JSON จากระบบเป็นเอกสารเตรียมข้อมูลภายใน — ยังไม่ใช่ e-Tax Invoice ลงลายมือชื่อ CA ตาม ม.86/4)
            </span>
          </div>
        )}

        {form.enableOutboundWht && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>โหมดออกใบ 50 ทวิ ขาจ่ายเปิดใช้งานอยู่:</strong> สามารถหักภาษี ณ ที่จ่าย 1%–5% ตอนบันทึกรายจ่ายจ้าง Outsource ในหน้า <strong>สมุดบัญชีรายรับ-รายจ่าย</strong> พิมพ์ใบ 50 ทวิ A4 และสรุปรายงานนำส่ง <strong>ภ.ง.ด.3 (บุคคลธรรมดา) / ภ.ง.ด.53 (นิติบุคคล)</strong> ได้ที่หน้าศูนย์ภาษี (ยื่นภายในวันที่ 7 ของเดือนถัดไป หรือวันที่ 15 ถ้ายื่น e-Filing)
            </span>
          </div>
        )}
      </form>

      {/* Firebase Spark Config & Auth */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-brand-navy" />
            <h3 className="font-heading text-base font-bold text-brand-navy">
              2. เชื่อมต่อ Firebase Spark Plan (Cloud Firestore + Auth)
            </h3>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
            Config Source ({firebaseConfigVersion >= 0 ? activeCfg.source : 'none'}) · Mode: {storageMode.toUpperCase()}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
          <label className="block font-semibold text-slate-700">
            วิธีลัด: วางโค้ด <code className="font-mono">firebaseConfig</code> จาก Firebase Console (ไม่ใช้ storageBucket)
          </label>
          <textarea
            rows={4}
            value={snippetInput}
            onChange={(e) => setSnippetInput(e.target.value)}
            placeholder={'const firebaseConfig = {\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "...",\n  messagingSenderId: "...",\n  appId: "..."\n};'}
            className="w-full rounded-lg border border-slate-300 p-2.5 font-mono text-[11px]"
          />
          <button
            type="button"
            onClick={handleParseSnippet}
            className="px-3.5 py-1.5 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark"
          >
            ดึงค่า Config อัตโนมัติและบันทึก
          </button>
        </div>

        <form onSubmit={handleSaveConfigFields} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <input
            type="text"
            placeholder="apiKey *"
            value={fbConfig.apiKey}
            onChange={(e) => setFbConfig({ ...fbConfig, apiKey: e.target.value })}
            className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px]"
          />
          <input
            type="text"
            placeholder="authDomain *"
            value={fbConfig.authDomain}
            onChange={(e) =>
              setFbConfig({ ...fbConfig, authDomain: e.target.value })
            }
            className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px]"
          />
          <input
            type="text"
            placeholder="projectId *"
            value={fbConfig.projectId}
            onChange={(e) =>
              setFbConfig({ ...fbConfig, projectId: e.target.value })
            }
            className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px]"
          />
          <input
            type="text"
            placeholder="messagingSenderId"
            value={fbConfig.messagingSenderId}
            onChange={(e) =>
              setFbConfig({ ...fbConfig, messagingSenderId: e.target.value })
            }
            className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px]"
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              placeholder="appId *"
              value={fbConfig.appId}
              onChange={(e) =>
                setFbConfig({ ...fbConfig, appId: e.target.value })
              }
              className="flex-1 min-w-0 rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px]"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-slate-800 text-white font-semibold shrink-0"
            >
              Save
            </button>
            {activeCfg.source === 'localStorage' && (
              <button
                type="button"
                onClick={handleResetConfig}
                className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                title="ล้าง Config"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>

        {/* Auth Box */}
        {activeCfg.config ? (
          authUser ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-emerald-900">
                    เข้าสู่ระบบแล้ว: {authUser.email ?? authUser.uid}
                  </div>
                  <div className="text-[11px] font-mono text-emerald-800">
                    Strict Path:{' '}
                    {orgWorkspaceId
                      ? `orgs/${orgWorkspaceId}/...`
                      : `users/${authUser.uid}/...`}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStorageMode(storageMode === 'live' ? 'demo' : 'live')
                    }
                    className="px-3 py-1.5 rounded-lg bg-brand-emerald text-white font-semibold"
                  >
                    {storageMode === 'live'
                      ? 'กำลังใช้งาน Live Firestore'
                      : 'สลับเป็น Live Firestore'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5" /> ออกจากระบบ
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-emerald-200 flex flex-wrap items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-emerald" />
                <span className="font-semibold text-emerald-900">
                  เริ่มต้น/รีเซ็ต Cloud Firestore ด้วยข้อมูลตัวอย่าง (คำเตือน: ล้างข้อมูลเดิมบน Cloud ทั้งหมด):
                </span>
                <button
                  type="button"
                  disabled={busyAuth}
                  onClick={() => setConfirmSeedCase('caseA')}
                  className="px-3 py-1.5 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark disabled:opacity-50"
                >
                  อัปโหลด Case A (บริการ)
                </button>
                <button
                  type="button"
                  disabled={busyAuth}
                  onClick={() => setConfirmSeedCase('caseB')}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
                >
                  อัปโหลด Case B (สินค้า/สต็อก)
                </button>
              </div>

              {storageMode === 'live' && dataset.settings.isTrainingMode ? (
                <div className="pt-2 border-t border-amber-300 bg-amber-50/90 -mx-4 -mb-4 px-4 py-3 rounded-b-xl flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        โหมดฝึกอบรม (Training Mode) กำลังเปิดอยู่
                      </div>
                      <div className="text-[11px] text-amber-800">
                        Firestore อนุญาตให้ล้างเอกสารทุกสถานะและประวัติสต็อกเพื่อการฝึกอบรม
                        เมื่อพร้อมใช้งานธุรกิจจริงให้กดปุ่มด้านขวาเพื่อล็อก Audit Trail
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAuth}
                    onClick={() => setConfirmExitTraining(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    เริ่มใช้งานจริง (ปิดโหมดฝึกอบรม)
                  </button>
                </div>
              ) : storageMode === 'live' ? (
                <div className="pt-2 border-t border-emerald-200 flex items-center gap-2 text-[11px] text-emerald-800">
                  <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    <strong>โหมดใช้งานจริง (Audit Trail Locked):</strong>{' '}
                    Firestore Security Rules ล็อกการลบเอกสารที่ไม่ใช่ Draft และประวัติสต็อกแล้ว
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-3">
              <div className="flex items-center gap-2 font-bold text-brand-navy">
                <KeyRound className="w-4 h-4" />
                เข้าสู่ระบบ Firebase Authentication
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  disabled={busyAuth}
                  onClick={() => void handleGoogleSignIn()}
                  className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50 shadow-sm disabled:opacity-50"
                >
                  {busyAuth ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google (แนะนำ)'}
                </button>
                <span className="text-[11px] text-slate-500">
                  หรือใช้อีเมล/รหัสผ่านด้านล่าง (ต้องเปิด Provider ที่ Firebase Console ก่อน)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="email"
                  placeholder="อีเมล"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
                <input
                  type="password"
                  placeholder="รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAuth}
                  onClick={() => void handleAuthAction('signin')}
                  className="px-4 py-2 rounded-lg bg-brand-navy text-white font-semibold disabled:opacity-50"
                >
                  เข้าสู่ระบบ (Sign In)
                </button>
                <button
                  type="button"
                  disabled={busyAuth}
                  onClick={() => void handleAuthAction('signup')}
                  className="px-4 py-2 rounded-lg border border-brand-navy text-brand-navy bg-white font-semibold disabled:opacity-50"
                >
                  สมัครบัญชีใหม่ (Sign Up)
                </button>
              </div>
            </div>
          )
        ) : (
          <p className="text-slate-500">
            * กรุณาวาง Firebase Config ด้านบนหรือตั้งค่าในไฟล์ <code className="font-mono">.env</code> ก่อนจึงจะเข้าสู่ระบบ Live Cloud ได้ (ดูคู่มือใน <code className="font-mono">docs/FIREBASE_SETUP_5MIN.md</code>)
          </p>
        )}
      </section>

      {/* Team & Multi-User RBAC + Workspace Scope */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-brand-navy" />
            <h3 className="font-heading text-base font-bold text-brand-navy">
              3. ทีมงาน สิทธิ์การใช้งาน (Multi-User RBAC) &amp; Org Workspace Scope
            </h3>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 font-semibold">
            Active Role: {ROLE_LABELS_TH[activeRole]}
          </span>
        </div>

        {/* Role Preview Switcher (Demo Mode) */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-slate-700 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-brand-emerald" />
              ทดสอบสิทธิ์แต่ละบทบาท (Role Preview Switcher{storageMode === 'demo' ? ' — Demo Mode' : ' — อ้างอิงสิทธิ์จากรายชื่อทีมใน Live Mode'})
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['owner', 'accountant', 'staff', 'viewer'] as WorkspaceRole[]).map(
              (r) => (
                <button
                  key={r}
                  type="button"
                  disabled={storageMode === 'live'}
                  onClick={() => setPreviewRole(r)}
                  className={`px-3 py-1.5 rounded-lg font-semibold border transition disabled:opacity-50 ${
                    activeRole === r
                      ? 'bg-brand-navy text-white border-brand-navy'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {ROLE_LABELS_TH[r]}
                </button>
              ),
            )}
          </div>
          <p className="text-[11px] text-slate-600">
            {ROLE_DESCRIPTIONS_TH[activeRole]}
          </p>
        </div>

        {/* Live Org Workspace Scope */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="font-semibold text-slate-700">
            ขอบเขตข้อมูล Live Cloud Firestore (Personal vs Organization Team)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="เว้นว่าง = ใช้ส่วนตัว users/{uid} · หรือระบุ orgId เช่น my-sme-team"
              value={orgIdInput}
              onChange={(e) => setOrgIdInput(e.target.value)}
              className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={() => setOrgWorkspaceId(orgIdInput)}
              className="px-3 py-1.5 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark"
            >
              ใช้งาน Org Workspace นี้
            </button>
            {orgWorkspaceId && (
              <button
                type="button"
                onClick={() => {
                  setOrgIdInput('');
                  setOrgWorkspaceId('');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
              >
                กลับไปใช้ users/&#123;uid&#125;
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            Path ปัจจุบันเมื่อเปิด Live Mode:{' '}
            <code className="font-mono font-semibold">
              {orgWorkspaceId ? `orgs/${orgWorkspaceId}/...` : 'users/{uid}/...'}
            </code>{' '}
            (บังคับสิทธิ์ระดับ Server ผ่าน <code>firestore.rules</code>)
          </p>
        </div>

        {/* Team Roster Management */}
        <div className="space-y-2.5">
          <div className="font-semibold text-slate-700">
            รายชื่อสมาชิกทีม ({(form.teamMembers ?? []).length} คน)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              placeholder="ชื่อสมาชิก"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="email"
              placeholder="อีเมล Firebase Auth"
              value={newMemberEmail}
              onChange={(e) => setNewMemberEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Firebase UID (ถ้ามี)"
              value={newMemberUid}
              onChange={(e) => setNewMemberUid(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-[11px]"
            />
            <select
              value={newMemberRole}
              onChange={(e) =>
                setNewMemberRole(e.target.value as WorkspaceRole)
              }
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            >
              <option value="accountant">Accountant (นักบัญชี)</option>
              <option value="staff">Staff (ขาย/คลัง)</option>
              <option value="viewer">Viewer (ดูรายงาน)</option>
              <option value="owner">Owner (เจ้าของร่วม)</option>
            </select>
            <button
              type="button"
              onClick={async () => {
                if (!newMemberName.trim() || !newMemberEmail.trim()) {
                  notify('error', 'กรุณาระบุชื่อและอีเมลสมาชิกทีม');
                  return;
                }
                const nextMember: WorkspaceMember = {
                  id: `MBR-${Date.now().toString(36).toUpperCase()}`,
                  name: newMemberName.trim(),
                  email: newMemberEmail.trim(),
                  role: newMemberRole,
                  uid: newMemberUid.trim() || undefined,
                  addedAt: new Date().toISOString().slice(0, 10),
                };
                const nextList = [...(form.teamMembers ?? []), nextMember];
                const ok = await saveSettings({ ...form, teamMembers: nextList });
                if (ok) {
                  setForm({ ...form, teamMembers: nextList });
                  setNewMemberName('');
                  setNewMemberEmail('');
                  setNewMemberUid('');
                }
              }}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-brand-emerald text-white font-semibold hover:bg-emerald-700"
            >
              <UserPlus className="w-3.5 h-3.5" /> เพิ่มสมาชิก
            </button>
          </div>

          {(form.teamMembers ?? []).length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="p-2.5 text-left">ชื่อสมาชิก</th>
                    <th className="p-2.5 text-left">อีเมล / UID</th>
                    <th className="p-2.5 text-left">บทบาท (Role)</th>
                    <th className="p-2.5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {(form.teamMembers ?? []).map((m) => (
                    <tr key={m.id} className="border-b border-slate-100">
                      <td className="p-2.5 font-semibold text-slate-800">{m.name}</td>
                      <td className="p-2.5 text-slate-600">
                        <div>{m.email}</div>
                        {m.uid && <div className="text-[10px] font-mono text-slate-400">UID: {m.uid}</div>}
                      </td>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 font-semibold text-slate-800">
                          {ROLE_LABELS_TH[m.role]}
                        </span>
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextList = (form.teamMembers ?? []).filter(
                              (x) => x.id !== m.id,
                            );
                            const ok = await saveSettings({
                              ...form,
                              teamMembers: nextList,
                            });
                            if (ok) setForm({ ...form, teamMembers: nextList });
                          }}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                          title="นำสมาชิกออก"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Permission Matrix */}
        <details className="border border-slate-200 rounded-lg p-3">
          <summary className="cursor-pointer font-semibold text-brand-navy">
            ดูตารางสิทธิ์ตามบทบาททั้งหมด (RBAC Permission Matrix — 4 Roles × 15 Capabilities)
          </summary>
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="p-2 text-left">ความสามารถ / สิทธิ์</th>
                  <th className="p-2 text-center">Owner</th>
                  <th className="p-2 text-center">Accountant</th>
                  <th className="p-2 text-center">Staff</th>
                  <th className="p-2 text-center">Viewer</th>
                </tr>
              </thead>
              <tbody>
                {ALL_PERMISSIONS.map((perm) => (
                  <tr key={perm} className="border-b border-slate-100">
                    <td className="p-2 text-slate-700">{PERMISSION_LABELS_TH[perm]}</td>
                    {(['owner', 'accountant', 'staff', 'viewer'] as WorkspaceRole[]).map(
                      (r) => (
                        <td key={r} className="p-2 text-center">
                          {hasPermission(r, perm) ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 inline" />
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <ConfirmDialog
        open={confirmSeedCase !== null}
        title="คำเตือนสำคัญ: ล้างข้อมูล Cloud Firestore ทั้งหมด"
        message={
          confirmSeedCase
            ? `การอัปโหลดข้อมูลตัวอย่าง (${
                confirmSeedCase === 'caseA' ? 'Case A: บริการ' : 'Case B: ค้าปลีก'
              }) จะลบข้อมูล ลูกค้า, สินค้า, เอกสาร, สมุดบัญชี และประวัติสต็อก ทั้งหมดในบัญชี users/${
                authUser?.uid ?? ''
              } บน Cloud Firestore แล้วเขียนทับด้วยข้อมูลตัวอย่างใหม่ทันที!\n\nหากมีข้อมูลธุรกิจจริงอยู่ ห้ามกดยืนยันเด็ดขาด`
            : ''
        }
        confirmLabel="ยืนยันล้างข้อมูลและอัปโหลด Seed"
        variant="danger"
        busy={busyAuth}
        onCancel={() => setConfirmSeedCase(null)}
        onConfirm={handleConfirmSeedCloud}
      />

      <ConfirmDialog
        open={confirmExitTraining}
        title="ยืนยันเริ่มใช้งานจริง (ปิดโหมดฝึกอบรม)"
        message="ระบบจะตั้งค่า isTrainingMode = false บน Cloud Firestore ทันที หลังจากนี้ Firestore Security Rules จะล็อกให้ลบเอกสารได้เฉพาะสถานะ Draft เท่านั้น (เอกสาร Submitted / Partial / Paid / Cancelled และประวัติสต็อก stock_ledger จะไม่สามารถลบได้ เพื่อรักษา Audit Trail ทางบัญชี)"
        confirmLabel="เริ่มใช้งานจริงทันที"
        variant="primary"
        busy={busyAuth}
        onCancel={() => setConfirmExitTraining(false)}
        onConfirm={handleConfirmExitTraining}
      />
    </div>
  );
};
