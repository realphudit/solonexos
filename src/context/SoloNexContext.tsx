import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { computeAlerts } from '../domain/alerts';
import { calculateDashboardMetrics, getTodayYmd } from '../domain/calculations';
import { convertQuotationToInvoice, generateNextId } from '../domain/documentLifecycle';
import { createCaseASeed, getSeedDataset } from '../seed';
import {
  clearRuntimeFirebaseConfig,
  getActiveFirebaseConfig,
  getFirebaseServices,
  saveRuntimeFirebaseConfig,
  type FirebaseWebConfig,
} from '../services/firebaseClient';
import { FirestoreAdapter } from '../services/firestoreAdapter';
import { LocalStorageAdapter } from '../services/localStorageAdapter';
import type { StorageAdapter } from '../services/storageAdapter';
import type {
  AlertSummary,
  BusinessDocument,
  BusinessMode,
  Customer,
  DashboardMetrics,
  DemoCaseKey,
  Item,
  LedgerEntry,
  NavPage,
  ShopSettings,
  SoloNexDataset,
  StockDirection,
  StorageMode,
} from '../types/solonexos';

const DEMO_CASE_PREF_KEY = 'solonexos_active_demo_case_v1';
const STORAGE_MODE_PREF_KEY = 'solonexos_storage_mode_v1';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface SoloNexContextValue {
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  storageMode: StorageMode;
  setStorageMode: (mode: StorageMode) => void;
  demoCase: DemoCaseKey;
  switchDemoCase: (key: DemoCaseKey) => Promise<void>;
  dataset: SoloNexDataset;
  metrics: DashboardMetrics;
  alerts: AlertSummary;
  loading: boolean;
  authUser: User | null;
  firebaseConfigVersion: number;
  isLiveReady: boolean;
  toast: ToastMessage | null;
  dismissToast: () => void;
  notify: (type: ToastMessage['type'], message: string) => void;
  printTarget: BusinessDocument | null;
  triggerPrint: (doc: BusinessDocument) => void;
  clearPrintTarget: () => void;
  // Auth & Firebase configuration
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  saveFirebaseWebConfig: (cfg: FirebaseWebConfig) => void;
  resetFirebaseWebConfig: () => void;
  // CRUD & Business Actions
  saveSettings: (next: ShopSettings) => Promise<void>;
  switchBusinessMode: (mode: BusinessMode) => Promise<void>;
  upsertCustomer: (customer: Customer) => Promise<void>;
  deleteCustomer: (customerId: string) => Promise<void>;
  upsertItem: (item: Item) => Promise<void>;
  deleteItem: (itemId: string) => Promise<void>;
  adjustStock: (
    itemId: string,
    direction: StockDirection,
    qty: number,
    date: string,
    note: string,
  ) => Promise<void>;
  saveDraftDocument: (doc: BusinessDocument) => Promise<void>;
  submitDocument: (docId: string) => Promise<void>;
  markDocumentPaid: (docId: string, paidDate?: string) => Promise<void>;
  cancelDocument: (docId: string) => Promise<void>;
  convertQtToInv: (qtDoc: BusinessDocument) => Promise<BusinessDocument>;
  addLedgerEntry: (entry: LedgerEntry) => Promise<void>;
  deleteLedgerEntry: (entryId: string) => Promise<void>;
  importCustomers: (rows: Customer[]) => Promise<number>;
  importItems: (rows: Item[]) => Promise<number>;
  importLedger: (rows: LedgerEntry[]) => Promise<number>;
  resetDemoToSeed: () => Promise<void>;
  seedLiveCloudFromCase: (key: DemoCaseKey) => Promise<void>;
}

const SoloNexContext = createContext<SoloNexContextValue | null>(null);

function readInitialDemoCase(): DemoCaseKey {
  if (typeof window === 'undefined') return 'caseA';
  const saved = window.localStorage.getItem(DEMO_CASE_PREF_KEY);
  return saved === 'caseB' ? 'caseB' : 'caseA';
}

function readInitialStorageMode(): StorageMode {
  if (typeof window === 'undefined') return 'demo';
  const saved = window.localStorage.getItem(STORAGE_MODE_PREF_KEY);
  return saved === 'live' ? 'live' : 'demo';
}

export const SoloNexProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [storageMode, setStorageModeState] = useState<StorageMode>(
    readInitialStorageMode,
  );
  const [demoCase, setDemoCase] = useState<DemoCaseKey>(readInitialDemoCase);
  const [dataset, setDataset] = useState<SoloNexDataset>(() =>
    getSeedDataset(readInitialDemoCase()),
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [firebaseConfigVersion, setFirebaseConfigVersion] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [printTarget, setPrintTarget] = useState<BusinessDocument | null>(null);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      const id = Date.now();
      setToast({ id, type, message });
      window.setTimeout(() => {
        setToast((prev) => (prev && prev.id === id ? null : prev));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  // Listen to Firebase Auth state whenever Firebase config exists
  useEffect(() => {
    const services = getFirebaseServices();
    if (!services) {
      setAuthUser(null);
      return;
    }
    const unsubscribe = onAuthStateChanged(services.auth, (user) => {
      setAuthUser(user);
    });
    return () => unsubscribe();
  }, [firebaseConfigVersion]);

  const activeAdapter: StorageAdapter = useMemo(() => {
    if (storageMode === 'live') {
      const services = getFirebaseServices();
      if (services && authUser) {
        return new FirestoreAdapter(services.db, authUser.uid);
      }
    }
    return new LocalStorageAdapter(demoCase);
  }, [storageMode, demoCase, authUser, firebaseConfigVersion]);

  const isLiveReady = Boolean(
    storageMode === 'live' && getFirebaseServices() && authUser,
  );

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await activeAdapter.loadAll();
      setDataset(loaded);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลได้';
      notify('error', msg);
    } finally {
      setLoading(false);
    }
  }, [activeAdapter, notify]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const setStorageMode = useCallback(
    (mode: StorageMode) => {
      if (mode === 'live') {
        const cfg = getActiveFirebaseConfig();
        if (!cfg.config) {
          notify(
            'info',
            'กรุณากรอกค่า Firebase Web Config และเข้าสู่ระบบที่หน้า Settings ก่อนเปิดใช้ Live Mode',
          );
          setActivePage('settings');
          return;
        }
      }
      setStorageModeState(mode);
      window.localStorage.setItem(STORAGE_MODE_PREF_KEY, mode);
    },
    [notify],
  );

  const switchDemoCase = useCallback(
    async (key: DemoCaseKey) => {
      setStorageModeState('demo');
      window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'demo');
      setDemoCase(key);
      window.localStorage.setItem(DEMO_CASE_PREF_KEY, key);
      notify(
        'info',
        key === 'caseA'
          ? 'สลับเป็น Demo Case A: KKN Solo Studio (โหมดบริการ)'
          : 'สลับเป็น Demo Case B: Isan Craft & Snack (โหมดขายสินค้า/สต็อก)',
      );
    },
    [notify],
  );

  const runAction = useCallback(
    async (fn: () => Promise<void>, successMessage?: string) => {
      try {
        await fn();
        await reload();
        if (successMessage) notify('success', successMessage);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างบันทึกข้อมูล';
        notify('error', msg);
        throw err;
      }
    },
    [reload, notify],
  );

  const asOfDate =
    storageMode === 'demo' && dataset.settings.demoAsOfDate
      ? dataset.settings.demoAsOfDate
      : getTodayYmd();

  const metrics = useMemo(
    () =>
      calculateDashboardMetrics(
        dataset.documents,
        dataset.ledger,
        dataset.settings.businessMode,
        asOfDate,
      ),
    [dataset.documents, dataset.ledger, dataset.settings.businessMode, asOfDate],
  );

  const alerts = useMemo(
    () => computeAlerts(dataset.documents, dataset.items, asOfDate),
    [dataset.documents, dataset.items, asOfDate],
  );

  const triggerPrint = useCallback((doc: BusinessDocument) => {
    setPrintTarget(doc);
    window.setTimeout(() => {
      window.print();
    }, 80);
  }, []);

  const clearPrintTarget = useCallback(() => setPrintTarget(null), []);

  const saveFirebaseWebConfig = useCallback(
    (cfg: FirebaseWebConfig) => {
      saveRuntimeFirebaseConfig(cfg);
      setFirebaseConfigVersion((v) => v + 1);
      notify('success', 'บันทึก Firebase Web Config เรียบร้อย กรุณาเข้าสู่ระบบเพื่อใช้งาน Live Cloud');
    },
    [notify],
  );

  const resetFirebaseWebConfig = useCallback(() => {
    clearRuntimeFirebaseConfig();
    setFirebaseConfigVersion((v) => v + 1);
    setStorageModeState('demo');
    window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'demo');
    notify('info', 'ล้างการตั้งค่า Firebase Config ที่บันทึกไว้บนเบราว์เซอร์แล้ว');
  }, [notify]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      const services = getFirebaseServices();
      if (!services) {
        throw new Error('ยังไม่ได้ตั้งค่า Firebase Web Config');
      }
      await signInWithEmailAndPassword(services.auth, email.trim(), password);
      setStorageModeState('live');
      window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
      notify('success', 'เข้าสู่ระบบ Firebase Auth สำเร็จ — เชื่อมต่อ Live Mode แล้ว');
    },
    [notify],
  );

  const signUpEmail = useCallback(
    async (email: string, password: string) => {
      const services = getFirebaseServices();
      if (!services) {
        throw new Error('ยังไม่ได้ตั้งค่า Firebase Web Config');
      }
      await createUserWithEmailAndPassword(
        services.auth,
        email.trim(),
        password,
      );
      setStorageModeState('live');
      window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
      notify('success', 'สร้างบัญชี Firebase Auth สำเร็จ — พร้อมใช้งาน Live Mode');
    },
    [notify],
  );

  const signInGoogle = useCallback(async () => {
    const services = getFirebaseServices();
    if (!services) {
      throw new Error('ยังไม่ได้ตั้งค่า Firebase Web Config');
    }
    const provider = new GoogleAuthProvider();
    await signInWithPopup(services.auth, provider);
    setStorageModeState('live');
    window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
    notify('success', 'เข้าสู่ระบบด้วย Google สำเร็จ — เชื่อมต่อ Live Mode แล้ว');
  }, [notify]);

  const signOutUser = useCallback(async () => {
    const services = getFirebaseServices();
    if (services) {
      await signOut(services.auth);
    }
    setStorageModeState('demo');
    window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'demo');
    notify('info', 'ออกจากระบบ Firebase แล้ว สลับกลับเป็น Demo Mode');
  }, [notify]);

  const saveSettings = useCallback(
    async (next: ShopSettings) => {
      await runAction(async () => {
        await activeAdapter.saveSettings(next);
      }, 'บันทึกการตั้งค่าร้านค้าเรียบร้อย');
    },
    [activeAdapter, runAction],
  );

  const switchBusinessMode = useCallback(
    async (mode: BusinessMode) => {
      await runAction(async () => {
        await activeAdapter.saveSettings({
          ...dataset.settings,
          businessMode: mode,
        });
      }, `สลับโหมดธุรกิจเป็น ${mode === 'service' ? 'งานบริการ (Service)' : 'ขายสินค้า/สต็อก (Retail)'}`);
    },
    [activeAdapter, dataset.settings, runAction],
  );

  const upsertCustomer = useCallback(
    async (customer: Customer) => {
      await runAction(async () => {
        await activeAdapter.upsertCustomer(customer);
      }, `บันทึกข้อมูลลูกค้า ${customer.name} แล้ว`);
    },
    [activeAdapter, runAction],
  );

  const deleteCustomer = useCallback(
    async (customerId: string) => {
      await runAction(async () => {
        await activeAdapter.deleteCustomer(customerId);
      }, `ลบลูกค้า ${customerId} แล้ว`);
    },
    [activeAdapter, runAction],
  );

  const upsertItem = useCallback(
    async (item: Item) => {
      await runAction(async () => {
        await activeAdapter.upsertItem(item);
      }, `บันทึกรายการ ${item.name} แล้ว`);
    },
    [activeAdapter, runAction],
  );

  const deleteItem = useCallback(
    async (itemId: string) => {
      await runAction(async () => {
        await activeAdapter.deleteItem(itemId);
      }, `ลบรายการ ${itemId} แล้ว`);
    },
    [activeAdapter, runAction],
  );

  const adjustStock = useCallback(
    async (
      itemId: string,
      direction: StockDirection,
      qty: number,
      date: string,
      note: string,
    ) => {
      await runAction(async () => {
        await activeAdapter.adjustStock(itemId, direction, qty, date, note);
      }, `บันทึกปรับสต็อก (${direction}) ${qty} หน่วยเรียบร้อย`);
    },
    [activeAdapter, runAction],
  );

  const saveDraftDocument = useCallback(
    async (doc: BusinessDocument) => {
      await runAction(async () => {
        await activeAdapter.saveDraftDocument(doc);
      }, `บันทึกฉบับร่าง ${doc.doc_id} เรียบร้อย`);
    },
    [activeAdapter, runAction],
  );

  const submitDocument = useCallback(
    async (docId: string) => {
      await runAction(async () => {
        await activeAdapter.submitDocument(docId);
      }, `ยืนยันเอกสาร ${docId} (Submit) สำเร็จ`);
    },
    [activeAdapter, runAction],
  );

  const markDocumentPaid = useCallback(
    async (docId: string, paidDate = getTodayYmd()) => {
      await runAction(async () => {
        await activeAdapter.markDocumentPaid(docId, paidDate);
      }, `บันทึกรับชำระเงิน ${docId} เรียบร้อย`);
    },
    [activeAdapter, runAction],
  );

  const cancelDocument = useCallback(
    async (docId: string) => {
      await runAction(async () => {
        await activeAdapter.cancelDocument(docId, getTodayYmd());
      }, `ยกเลิกเอกสาร ${docId} (และคืนสต็อกถ้ามี) เรียบร้อย`);
    },
    [activeAdapter, runAction],
  );

  const convertQtToInv = useCallback(
    async (qtDoc: BusinessDocument): Promise<BusinessDocument> => {
      const prefix =
        dataset.settings.businessMode === 'retail' ? 'ORD-' : 'INV-';
      const nextInvId = generateNextId(
        prefix,
        dataset.documents.map((d) => d.doc_id),
      );
      const issueDate =
        storageMode === 'demo' && dataset.settings.demoAsOfDate
          ? dataset.settings.demoAsOfDate
          : getTodayYmd();
      const draftInv = convertQuotationToInvoice(qtDoc, nextInvId, issueDate);
      await runAction(async () => {
        await activeAdapter.saveDraftDocument(draftInv);
      }, `แปลง ${qtDoc.doc_id} → ฉบับร่าง ${draftInv.doc_id} สำเร็จ`);
      return draftInv;
    },
    [
      activeAdapter,
      dataset.documents,
      dataset.settings.businessMode,
      dataset.settings.demoAsOfDate,
      runAction,
      storageMode,
    ],
  );

  const addLedgerEntry = useCallback(
    async (entry: LedgerEntry) => {
      await runAction(async () => {
        await activeAdapter.addLedgerEntry(entry);
      }, `บันทึกรายการบัญชี ${entry.entry_id} เรียบร้อย`);
    },
    [activeAdapter, runAction],
  );

  const deleteLedgerEntry = useCallback(
    async (entryId: string) => {
      await runAction(async () => {
        await activeAdapter.deleteLedgerEntry(entryId);
      }, `ลบรายการบัญชี ${entryId} แล้ว`);
    },
    [activeAdapter, runAction],
  );

  const importCustomers = useCallback(
    async (rows: Customer[]) => {
      let count = 0;
      await runAction(async () => {
        count = await activeAdapter.importCustomers(rows);
      }, `นำเข้าข้อมูลลูกค้า ${rows.length} รายการสำเร็จ`);
      return count;
    },
    [activeAdapter, runAction],
  );

  const importItems = useCallback(
    async (rows: Item[]) => {
      let count = 0;
      await runAction(async () => {
        count = await activeAdapter.importItems(rows);
      }, `นำเข้าข้อมูลสินค้า/บริการ ${rows.length} รายการสำเร็จ`);
      return count;
    },
    [activeAdapter, runAction],
  );

  const importLedger = useCallback(
    async (rows: LedgerEntry[]) => {
      let count = 0;
      await runAction(async () => {
        count = await activeAdapter.importLedger(rows);
      }, `นำเข้ารายการบัญชี ${rows.length} รายการสำเร็จ`);
      return count;
    },
    [activeAdapter, runAction],
  );

  const resetDemoToSeed = useCallback(async () => {
    const adapter = new LocalStorageAdapter(demoCase);
    const seed = getSeedDataset(demoCase);
    await adapter.replaceWithSeed(seed);
    setStorageModeState('demo');
    window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'demo');
    await reload();
    notify('success', 'รีเซ็ตข้อมูลจำลองกลับเป็นค่าเริ่มต้นตรงตามคู่มือแล้ว');
  }, [demoCase, reload, notify]);

  const seedLiveCloudFromCase = useCallback(
    async (key: DemoCaseKey) => {
      const services = getFirebaseServices();
      if (!services || !authUser) {
        throw new Error('กรุณาเชื่อมต่อและเข้าสู่ระบบ Firebase ก่อนอัปโหลด Seed');
      }
      const adapter = new FirestoreAdapter(services.db, authUser.uid);
      const seed = getSeedDataset(key);
      // Clear demoAsOfDate so live business tracks real dates (or allow toggle)
      const liveSeed: SoloNexDataset = {
        ...seed,
        settings: {
          ...seed.settings,
          updatedAt: new Date().toISOString(),
        },
      };
      await runAction(async () => {
        await adapter.replaceWithSeed(liveSeed);
      }, `อัปโหลดข้อมูลตัวอย่าง ${key === 'caseA' ? 'Case A' : 'Case B'} ขึ้น Cloud Firestore สำเร็จ`);
    },
    [authUser, runAction],
  );

  const value: SoloNexContextValue = {
    activePage,
    setActivePage,
    storageMode,
    setStorageMode,
    demoCase,
    switchDemoCase,
    dataset: dataset ?? createCaseASeed(),
    metrics,
    alerts,
    loading,
    authUser,
    firebaseConfigVersion,
    isLiveReady,
    toast,
    dismissToast,
    notify,
    printTarget,
    triggerPrint,
    clearPrintTarget,
    signInEmail,
    signUpEmail,
    signInGoogle,
    signOutUser,
    saveFirebaseWebConfig,
    resetFirebaseWebConfig,
    saveSettings,
    switchBusinessMode,
    upsertCustomer,
    deleteCustomer,
    upsertItem,
    deleteItem,
    adjustStock,
    saveDraftDocument,
    submitDocument,
    markDocumentPaid,
    cancelDocument,
    convertQtToInv,
    addLedgerEntry,
    deleteLedgerEntry,
    importCustomers,
    importItems,
    importLedger,
    resetDemoToSeed,
    seedLiveCloudFromCase,
  };

  return (
    <SoloNexContext.Provider value={value}>{children}</SoloNexContext.Provider>
  );
};

export function useSoloNex(): SoloNexContextValue {
  const ctx = useContext(SoloNexContext);
  if (!ctx) {
    throw new Error('useSoloNex must be used inside SoloNexProvider');
  }
  return ctx;
}
