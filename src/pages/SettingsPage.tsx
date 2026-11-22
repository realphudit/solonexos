import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  KeyRound,
  LogOut,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useSoloNex } from '../context/SoloNexContext';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { PromptPayQrCard } from '../components/common/PromptPayQrCard';
import {
  getActiveFirebaseConfig,
  type FirebaseWebConfig,
} from '../services/firebaseClient';
import type { BusinessMode, DemoCaseKey, ShopSettings } from '../types/solonexos';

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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>คำเตือนด้านกฎหมาย VAT:</strong> SoloNexOS v1.0 ออกแบบมาสำหรับผู้ประกอบการนอกระบบ VAT (ยังไม่มีระบบคำนวณ VAT 7%, ภาษีซื้อ-ขาย ภ.พ.30 หรือใบกำกับภาษีตามมาตรา 86/4 แห่งประมวลรัษฎากร) — หากกิจการจด VAT แล้ว โปรดใช้เอกสารจาก SoloNexOS เป็นเพียงใบแจ้งยอดภายในและออกใบกำกับภาษีจริงผ่านระบบบัญชีที่รองรับ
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
                    Strict Path: users/{authUser.uid}/...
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
    </div>
  );
};
