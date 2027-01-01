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
import {
  calculateDashboardMetrics,
  getAvailablePeriods,
  getTodayYmd,
} from '../domain/calculations';
import {
  assertSafeDocId,
  convertQuotationToInvoice,
  generateNextId,
  type CashSaleInput,
  type IssueCreditNoteInput,
  type RecordPaymentInput,
  type StockPurchaseExpenseInput,
} from '../domain/documentLifecycle';
import {
  assertPermission,
  hasPermission,
  ROLE_LABELS_TH,
  type Permission,
} from '../domain/rbac';
import {
  buildSnapshotFilename,
  buildSnapshotJson,
  parseSnapshotJson,
} from '../domain/snapshot';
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
  PeriodFilter,
  ShopSettings,
  SoloNexDataset,
  StockDirection,
  StorageMode,
  WorkspaceRole,
} from '../types/solonexos';

const DEMO_CASE_PREF_KEY = 'solonexos_active_demo_case_v1';
const STORAGE_MODE_PREF_KEY = 'solonexos_storage_mode_v1';
const ORG_WORKSPACE_PREF_KEY = 'solonexos_org_workspace_id_v1';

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
  switchDemoCase: (key: DemoCaseKey) => void;
  dataset: SoloNexDataset;
  periodFilter: PeriodFilter;
  setPeriodFilter: (filter: PeriodFilter) => void;
  availablePeriods: { years: string[]; quarters: string[]; months: string[] };
  metrics: DashboardMetrics;
  alerts: AlertSummary;
  initialLoading: boolean;
  mutating: boolean;
  authReady: boolean;
  authUser: User | null;
  needsLiveAuth: boolean;
  firebaseConfigVersion: number;
  isLiveReady: boolean;
  activeRole: WorkspaceRole;
  setPreviewRole: (role: WorkspaceRole) => void;
  can: (perm: Permission) => boolean;
  orgWorkspaceId: string;
  setOrgWorkspaceId: (orgId: string) => void;
  toast: ToastMessage | null;
  dismissToast: () => void;
  notify: (type: ToastMessage['type'], message: string) => void;
  printTarget: BusinessDocument | null;
  triggerPrint: (doc: BusinessDocument) => void;
  clearPrintTarget: () => void;
  printWhtEntry: LedgerEntry | null;
  triggerPrintWht: (entry: LedgerEntry) => void;
  clearPrintWhtTarget: () => void;
  refreshFromStorage: () => Promise<void>;
  // Auth & Firebase configuration
  signInEmail: (email: string, password: string) => Promise<boolean>;
  signUpEmail: (email: string, password: string) => Promise<boolean>;
  signInGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  saveFirebaseWebConfig: (cfg: FirebaseWebConfig) => boolean;
  resetFirebaseWebConfig: () => void;
  // CRUD & Business Actions (return true / entity on success, false / null on handled error)
  saveSettings: (next: ShopSettings) => Promise<boolean>;
  switchBusinessMode: (mode: BusinessMode) => Promise<boolean>;
  upsertCustomer: (customer: Customer) => Promise<boolean>;
  deleteCustomer: (customerId: string) => Promise<boolean>;
  upsertItem: (item: Item) => Promise<boolean>;
  deleteItem: (itemId: string) => Promise<boolean>;
  adjustStock: (
    itemId: string,
    direction: StockDirection,
    qty: number,
    date: string,
    note: string,
    purchaseExpense?: StockPurchaseExpenseInput,
  ) => Promise<boolean>;
  saveDraftDocument: (doc: BusinessDocument) => Promise<boolean>;
  deleteDraftDocument: (docId: string) => Promise<boolean>;
  submitDocument: (docId: string) => Promise<boolean>;
  cashSaleDocument: (
    doc: BusinessDocument,
    input: CashSaleInput,
  ) => Promise<boolean>;
  markDocumentPaid: (docId: string, paidDate?: string) => Promise<boolean>;
  recordPayment: (
    docId: string,
    input: RecordPaymentInput,
  ) => Promise<boolean>;
  issueCreditNote: (
    originalDocId: string,
    input: IssueCreditNoteInput,
  ) => Promise<boolean>;
  updateWhtCertStatus: (
    docId: string,
    received: boolean,
    certNo?: string,
  ) => Promise<boolean>;
  cancelDocument: (docId: string) => Promise<boolean>;
  convertQtToInv: (qtDoc: BusinessDocument) => Promise<BusinessDocument | null>;
  addLedgerEntry: (entry: LedgerEntry) => Promise<boolean>;
  deleteLedgerEntry: (entryId: string) => Promise<boolean>;
  importCustomers: (rows: Customer[]) => Promise<number | null>;
  importItems: (rows: Item[]) => Promise<number | null>;
  importLedger: (rows: LedgerEntry[]) => Promise<number | null>;
  resetDemoToSeed: () => Promise<void>;
  exportSnapshotJson: () => void;
  restoreSnapshotJson: (rawJson: string) => Promise<boolean>;
  seedLiveCloudFromCase: (key: DemoCaseKey) => Promise<boolean>;
}

const SoloNexContext = createContext<SoloNexContextValue | null>(null);

function readInitialDemoCase(): DemoCaseKey {
  if (typeof window === 'undefined') return 'caseA';
  const saved = window.localStorage.getItem(DEMO_CASE_PREF_KEY);
  if (saved === 'caseB') return 'caseB';
  if (saved === 'myShop') return 'myShop';
  return 'caseA';
}

function readInitialStorageMode(): StorageMode {
  if (typeof window === 'undefined') return 'demo';
  const saved = window.localStorage.getItem(STORAGE_MODE_PREF_KEY);
  return saved === 'live' ? 'live' : 'demo';
}

function readInitialOrgWorkspaceId(): string {
  if (typeof window === 'undefined') return '';
  return (window.localStorage.getItem(ORG_WORKSPACE_PREF_KEY) ?? '').trim();
}

function upsertById<T>(
  list: T[],
  record: T,
  getId: (item: T) => string,
  prepend = false,
): T[] {
  const id = getId(record);
  const idx = list.findIndex((item) => getId(item) === id);
  if (idx >= 0) {
    return list.map((item, i) => (i === idx ? record : item));
  }
  return prepend ? [record, ...list] : [...list, record];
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
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>({
    type: 'all',
  });
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [mutating, setMutating] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseConfigVersion, setFirebaseConfigVersion] = useState(0);
  const [previewRole, setPreviewRoleState] = useState<WorkspaceRole>('owner');
  const [orgWorkspaceId, setOrgWorkspaceIdState] = useState<string>(
    readInitialOrgWorkspaceId,
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [printTarget, setPrintTarget] = useState<BusinessDocument | null>(null);
  const [printWhtEntry, setPrintWhtEntry] = useState<LedgerEntry | null>(null);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      const id = Date.now() + Math.random();
      setToast({ id, type, message });
      window.setTimeout(() => {
        setToast((prev) => (prev && prev.id === id ? null : prev));
      }, 5000);
    },
    [],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    const services = getFirebaseServices();
    if (!services) {
      setAuthUser(null);
      setAuthReady(true);
      return;
    }
    setAuthReady(false);
    const unsubscribe = onAuthStateChanged(services.auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, [firebaseConfigVersion]);

  const services = useMemo(
    () => getFirebaseServices(),
    [firebaseConfigVersion],
  );
  const isLiveReady = Boolean(storageMode === 'live' && services && authUser);
  const needsLiveAuth = Boolean(storageMode === 'live' && !isLiveReady);

  const activeAdapter: StorageAdapter | null = useMemo(() => {
    if (storageMode === 'live') {
      if (services && authUser) {
        return new FirestoreAdapter(
          services.db,
          authUser.uid,
          orgWorkspaceId || undefined,
        );
      }
      return null;
    }
    return new LocalStorageAdapter(demoCase);
  }, [storageMode, demoCase, services, authUser, orgWorkspaceId]);

  const activeRole: WorkspaceRole = useMemo(() => {
    if (storageMode !== 'live' || !authUser) {
      return previewRole;
    }
    const members = dataset.settings.teamMembers ?? [];
    const matched = members.find(
      (m) =>
        (m.uid && m.uid === authUser.uid) ||
        (m.email &&
          authUser.email &&
          m.email.toLowerCase() === authUser.email.toLowerCase()),
    );
    return matched?.role ?? 'owner';
  }, [authUser, dataset.settings.teamMembers, previewRole, storageMode]);

  const can = useCallback(
    (perm: Permission) => hasPermission(activeRole, perm),
    [activeRole],
  );

  const setPreviewRole = useCallback(
    (role: WorkspaceRole) => {
      setPreviewRoleState(role);
      notify(
        'info',
        `จำลองมุมมองบทบาท: ${ROLE_LABELS_TH[role]}`,
      );
    },
    [notify],
  );

  const setOrgWorkspaceId = useCallback(
    (rawOrgId: string) => {
      const trimmed = rawOrgId.trim();
      try {
        const cleanOrg = trimmed
          ? assertSafeDocId(trimmed, 'Organization Workspace ID')
          : '';
        setOrgWorkspaceIdState(cleanOrg);
        window.localStorage.setItem(ORG_WORKSPACE_PREF_KEY, cleanOrg);
        notify(
          'info',
          cleanOrg
            ? `ตั้งค่า Live Workspace เป็นทีมร่วมกัน: orgs/${cleanOrg}`
            : 'ตั้งค่า Live Workspace เป็นบัญชีส่วนตัว: users/{uid}',
        );
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Org Workspace ID ไม่ถูกต้อง',
        );
      }
    },
    [notify],
  );

  const refreshFromStorage = useCallback(async () => {
    if (storageMode === 'live') {
      if (!authReady) return;
      if (!activeAdapter) {
        setInitialLoading(false);
        return;
      }
    }
    if (!activeAdapter) {
      setInitialLoading(false);
      return;
    }
    setInitialLoading(true);
    try {
      const loaded = await activeAdapter.loadAll();
      setDataset(loaded);
      setPeriodFilter({ type: 'all' });
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลได้',
      );
    } finally {
      setInitialLoading(false);
    }
  }, [activeAdapter, authReady, notify, storageMode]);

  useEffect(() => {
    void refreshFromStorage();
  }, [refreshFromStorage]);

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
        if (!authUser) {
          setPreviewRoleState('owner');
          setStorageModeState('live');
          window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
          setActivePage('settings');
          notify(
            'info',
            'กำลังเข้าสู่โหมด Live — กรุณาเข้าสู่ระบบ Firebase Auth เพื่อดึงข้อมูลของคุณ',
          );
          return;
        }
        setPreviewRoleState('owner');
      }
      setStorageModeState(mode);
      window.localStorage.setItem(STORAGE_MODE_PREF_KEY, mode);
    },
    [authUser, notify],
  );

  const switchDemoCase = useCallback(
    (key: DemoCaseKey) => {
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

  const requireAdapter = useCallback((): StorageAdapter => {
    if (!activeAdapter) {
      setActivePage('settings');
      throw new Error(
        'คุณอยู่ใน Live Mode แต่ยังไม่ได้เข้าสู่ระบบ Firebase — กรุณา Sign-In ที่หน้า Settings ก่อนบันทึกข้อมูล',
      );
    }
    return activeAdapter;
  }, [activeAdapter]);

  const runMutation = useCallback(
    async <T,>(
      fn: (adapter: StorageAdapter) => Promise<T>,
      onSuccessPatch: (result: T, prev: SoloNexDataset) => SoloNexDataset,
      successMessage?: string,
      requiredPermission?: Permission,
      actionLabel?: string,
    ): Promise<T | null> => {
      setMutating(true);
      try {
        if (requiredPermission) {
          assertPermission(activeRole, requiredPermission, actionLabel);
        }
        const adapter = requireAdapter();
        const result = await fn(adapter);
        setDataset((prev) => onSuccessPatch(result, prev));
        if (successMessage) notify('success', successMessage);
        return result;
      } catch (err) {
        notify(
          'error',
          err instanceof Error
            ? err.message
            : 'เกิดข้อผิดพลาดระหว่างบันทึกข้อมูล',
        );
        return null;
      } finally {
        setMutating(false);
      }
    },
    [activeRole, notify, requireAdapter],
  );

  const asOfDate =
    storageMode === 'demo' && dataset.settings.demoAsOfDate
      ? dataset.settings.demoAsOfDate
      : getTodayYmd();

  const availablePeriods = useMemo(
    () => getAvailablePeriods(dataset.documents, dataset.ledger),
    [dataset.documents, dataset.ledger],
  );

  const metrics = useMemo(
    () =>
      calculateDashboardMetrics(
        dataset.documents,
        dataset.ledger,
        dataset.settings.businessMode,
        asOfDate,
        periodFilter,
      ),
    [
      dataset.documents,
      dataset.ledger,
      dataset.settings.businessMode,
      asOfDate,
      periodFilter,
    ],
  );

  const alerts = useMemo(
    () =>
      computeAlerts(
        dataset.documents,
        dataset.items,
        asOfDate,
        dataset.settings.businessMode,
      ),
    [dataset.documents, dataset.items, asOfDate, dataset.settings.businessMode],
  );

  const triggerPrint = useCallback((doc: BusinessDocument) => {
    setPrintWhtEntry(null);
    setPrintTarget(doc);
    window.setTimeout(() => {
      window.print();
    }, 120);
  }, []);

  const clearPrintTarget = useCallback(() => setPrintTarget(null), []);

  const triggerPrintWht = useCallback((entry: LedgerEntry) => {
    setPrintTarget(null);
    setPrintWhtEntry(entry);
    window.setTimeout(() => {
      window.print();
    }, 120);
  }, []);

  const clearPrintWhtTarget = useCallback(() => setPrintWhtEntry(null), []);

  const saveFirebaseWebConfig = useCallback(
    (cfg: FirebaseWebConfig): boolean => {
      try {
        saveRuntimeFirebaseConfig(cfg);
        setFirebaseConfigVersion((v) => v + 1);
        notify(
          'success',
          'บันทึก Firebase Web Config เรียบร้อย กรุณาเข้าสู่ระบบเพื่อใช้งาน Live Cloud',
        );
        return true;
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Firebase Config ไม่ถูกต้อง',
        );
        return false;
      }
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
    async (email: string, password: string): Promise<boolean> => {
      try {
        const s = getFirebaseServices();
        if (!s) throw new Error('ยังไม่ได้ตั้งค่า Firebase Web Config');
        await signInWithEmailAndPassword(s.auth, email.trim(), password);
        setStorageModeState('live');
        window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
        notify('success', 'เข้าสู่ระบบ Firebase Auth สำเร็จ — เชื่อมต่อ Live Mode แล้ว');
        return true;
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ',
        );
        return false;
      }
    },
    [notify],
  );

  const signUpEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      try {
        const s = getFirebaseServices();
        if (!s) throw new Error('ยังไม่ได้ตั้งค่า Firebase Web Config');
        await createUserWithEmailAndPassword(s.auth, email.trim(), password);
        setStorageModeState('live');
        window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
        notify('success', 'สร้างบัญชี Firebase Auth สำเร็จ — พร้อมใช้งาน Live Mode');
        return true;
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'สมัครบัญชีไม่สำเร็จ',
        );
        return false;
      }
    },
    [notify],
  );

  const signInGoogle = useCallback(async (): Promise<boolean> => {
    try {
      const s = getFirebaseServices();
      if (!s) throw new Error('ยังไม่ได้ตั้งค่า Firebase Web Config');
      const provider = new GoogleAuthProvider();
      await signInWithPopup(s.auth, provider);
      setStorageModeState('live');
      window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
      notify('success', 'เข้าสู่ระบบด้วย Google สำเร็จ — เชื่อมต่อ Live Mode แล้ว');
      return true;
    } catch (err) {
      notify(
        'error',
        err instanceof Error
          ? err.message
          : 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ',
      );
      return false;
    }
  }, [notify]);

  const signOutUser = useCallback(async () => {
    const s = getFirebaseServices();
    if (s) {
      await signOut(s.auth);
    }
    setStorageModeState('demo');
    window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'demo');
    notify('info', 'ออกจากระบบ Firebase แล้ว สลับกลับเป็น Demo Mode');
  }, [notify]);

  const saveSettings = useCallback(
    async (next: ShopSettings): Promise<boolean> => {
      const saved = await runMutation(
        (adapter) => adapter.saveSettings(next),
        (settings, prev) => ({ ...prev, settings }),
        'บันทึกการตั้งค่าร้านค้าเรียบร้อย',
        'settings:write',
        'บันทึกการตั้งค่าร้านค้า/ทีมงาน',
      );
      return saved !== null;
    },
    [runMutation],
  );

  const switchBusinessMode = useCallback(
    async (mode: BusinessMode): Promise<boolean> => {
      const saved = await runMutation(
        (adapter) =>
          adapter.saveSettings({ ...dataset.settings, businessMode: mode }),
        (settings, prev) => ({ ...prev, settings }),
        `สลับโหมดธุรกิจเป็น ${mode === 'service' ? 'งานบริการ (Service)' : 'ขายสินค้า/สต็อก (Retail)'}`,
        'settings:write',
        'สลับโหมดธุรกิจ',
      );
      return saved !== null;
    },
    [dataset.settings, runMutation],
  );

  const upsertCustomer = useCallback(
    async (customer: Customer): Promise<boolean> => {
      const saved = await runMutation(
        (adapter) => adapter.upsertCustomer(customer),
        (c, prev) => ({
          ...prev,
          customers: upsertById(prev.customers, c, (x) => x.customer_id),
        }),
        `บันทึกข้อมูลลูกค้า ${customer.name} แล้ว`,
        'customers:write',
        'บันทึกข้อมูลลูกค้า',
      );
      return saved !== null;
    },
    [runMutation],
  );

  const deleteCustomer = useCallback(
    async (customerId: string): Promise<boolean> => {
      const res = await runMutation(
        async (adapter) => {
          await adapter.deleteCustomer(customerId);
          return customerId;
        },
        (id, prev) => ({
          ...prev,
          customers: prev.customers.filter((c) => c.customer_id !== id),
        }),
        `ลบลูกค้า ${customerId} แล้ว`,
        'customers:write',
        'ลบข้อมูลลูกค้า',
      );
      return res !== null;
    },
    [runMutation],
  );

  const upsertItem = useCallback(
    async (item: Item): Promise<boolean> => {
      const saved = await runMutation(
        (adapter) => adapter.upsertItem(item),
        (it, prev) => ({
          ...prev,
          items: upsertById(prev.items, it, (x) => x.item_id),
        }),
        `บันทึกรายการ ${item.name} แล้ว`,
        'items:write',
        'บันทึกข้อมูลสินค้า/บริการ',
      );
      return saved !== null;
    },
    [runMutation],
  );

  const deleteItem = useCallback(
    async (itemId: string): Promise<boolean> => {
      const res = await runMutation(
        async (adapter) => {
          await adapter.deleteItem(itemId);
          return itemId;
        },
        (id, prev) => ({
          ...prev,
          items: prev.items.filter((it) => it.item_id !== id),
        }),
        `ลบรายการ ${itemId} แล้ว`,
        'items:write',
        'ลบสินค้า/บริการ',
      );
      return res !== null;
    },
    [runMutation],
  );

  const adjustStock = useCallback(
    async (
      itemId: string,
      direction: StockDirection,
      qty: number,
      date: string,
      note: string,
      purchaseExpense?: StockPurchaseExpenseInput,
    ): Promise<boolean> => {
      const plan = await runMutation(
        (adapter) => {
          assertPermission(activeRole, 'stock:adjust', 'ปรับยอดสต็อกสินค้า');
          if (purchaseExpense) {
            assertPermission(
              activeRole,
              'ledger:write',
              'บันทึกรายจ่ายค่าซื้อสินค้า/ภาษีซื้อ',
            );
          }
          return adapter.adjustStock(
            itemId,
            direction,
            qty,
            date,
            note,
            purchaseExpense,
          );
        },
        (p, prev) => ({
          ...prev,
          items: upsertById(prev.items, p.updatedItem, (x) => x.item_id),
          stockLedger: [...prev.stockLedger, p.stockMove],
          ledger: p.ledgerEntry ? [p.ledgerEntry, ...prev.ledger] : prev.ledger,
        }),
        purchaseExpense
          ? `รับสต็อกเข้า +${qty} หน่วย และบันทึกรายจ่ายซื้อสินค้าลงสมุดบัญชีเรียบร้อย`
          : `บันทึกปรับสต็อก (${direction}) ${qty} หน่วยเรียบร้อย`,
      );
      return plan !== null;
    },
    [activeRole, runMutation],
  );

  const saveDraftDocument = useCallback(
    async (doc: BusinessDocument): Promise<boolean> => {
      const saved = await runMutation(
        (adapter) => adapter.saveDraftDocument(doc),
        (d, prev) => ({
          ...prev,
          documents: upsertById(prev.documents, d, (x) => x.doc_id, true),
        }),
        `บันทึกฉบับร่าง ${doc.doc_id} เรียบร้อย`,
        'documents:draft',
        'สร้าง/แก้ไขเอกสาร Draft',
      );
      return saved !== null;
    },
    [runMutation],
  );

  const deleteDraftDocument = useCallback(
    async (docId: string): Promise<boolean> => {
      const res = await runMutation(
        async (adapter) => {
          await adapter.deleteDraftDocument(docId);
          return docId;
        },
        (id, prev) => ({
          ...prev,
          documents: prev.documents.filter((d) => d.doc_id !== id),
        }),
        `ลบฉบับร่าง ${docId} แล้ว`,
        'documents:draft',
        'ลบเอกสาร Draft',
      );
      return res !== null;
    },
    [runMutation],
  );

  const submitDocument = useCallback(
    async (docId: string): Promise<boolean> => {
      const plan = await runMutation(
        (adapter) => adapter.submitDocument(docId),
        (p, prev) => {
          const itemUpdates = new Map(
            p.updatedItems.map((it) => [it.item_id, it]),
          );
          return {
            ...prev,
            items: prev.items.map((it) => itemUpdates.get(it.item_id) ?? it),
            documents: prev.documents.map((d) =>
              d.doc_id === docId ? p.updatedDoc : d,
            ),
            ledger: p.ledgerEntry
              ? [p.ledgerEntry, ...prev.ledger]
              : prev.ledger,
            stockLedger: [...prev.stockLedger, ...p.stockMoves],
          };
        },
        `ยืนยันเอกสาร ${docId} (Submit) สำเร็จ`,
        'documents:submit',
        'ยืนยันเอกสาร (Submit)',
      );
      return plan !== null;
    },
    [runMutation],
  );

  const cashSaleDocument = useCallback(
    async (doc: BusinessDocument, input: CashSaleInput): Promise<boolean> => {
      const plan = await runMutation(
        (adapter) => {
          assertPermission(activeRole, 'documents:draft', 'สร้าง/แก้ไขเอกสารขายสด');
          assertPermission(activeRole, 'documents:submit', 'ยืนยันเอกสารขายสด');
          assertPermission(activeRole, 'documents:payment', 'รับชำระเงินสดทันที');
          return adapter.cashSaleDocument(doc, input);
        },
        (p, prev) => {
          const itemUpdates = new Map(
            p.updatedItems.map((it) => [it.item_id, it]),
          );
          return {
            ...prev,
            items: prev.items.map((it) => itemUpdates.get(it.item_id) ?? it),
            documents: upsertById(prev.documents, p.updatedDoc, (x) => x.doc_id, true),
            ledger: [p.ledgerEntry, ...prev.ledger],
            stockLedger: [...prev.stockLedger, ...p.stockMoves],
          };
        },
        `ขายสด ${doc.doc_id} (Submit + รับเงินครบแล้ว) สำเร็จ`,
      );
      return plan !== null;
    },
    [activeRole, runMutation],
  );

  const markDocumentPaid = useCallback(
    async (docId: string, paidDate = getTodayYmd()): Promise<boolean> => {
      const plan = await runMutation(
        (adapter) => adapter.markDocumentPaid(docId, paidDate),
        (p, prev) => {
          const ledgerUpdates = new Map(
            p.updatedLedgerEntries.map((l) => [l.entry_id, l]),
          );
          return {
            ...prev,
            documents: prev.documents.map((d) =>
              d.doc_id === docId ? p.updatedDoc : d,
            ),
            ledger: prev.ledger.map(
              (l) => ledgerUpdates.get(l.entry_id) ?? l,
            ),
          };
        },
        `บันทึกรับชำระเงิน ${docId} เรียบร้อย`,
        'documents:payment',
        'บันทึกรับชำระเงิน',
      );
      return plan !== null;
    },
    [runMutation],
  );

  const recordPayment = useCallback(
    async (docId: string, input: RecordPaymentInput): Promise<boolean> => {
      const plan = await runMutation(
        (adapter) => adapter.recordPayment(docId, input),
        (p, prev) => {
          const ledgerUpdates = new Map(
            p.updatedLedgerEntries.map((l) => [l.entry_id, l]),
          );
          return {
            ...prev,
            documents: prev.documents.map((d) =>
              d.doc_id === docId ? p.updatedDoc : d,
            ),
            ledger: [
              ...p.newLedgerEntries,
              ...prev.ledger.map((l) => ledgerUpdates.get(l.entry_id) ?? l),
            ],
          };
        },
        `บันทึกรับชำระสำหรับ ${docId} เรียบร้อย`,
        'documents:payment',
        'บันทึกรับชำระ/มัดจำ',
      );
      return plan !== null;
    },
    [runMutation],
  );

  const issueCreditNote = useCallback(
    async (
      originalDocId: string,
      input: IssueCreditNoteInput,
    ): Promise<boolean> => {
      const plan = await runMutation(
        (adapter) => adapter.issueCreditNote(originalDocId, input),
        (p, prev) => {
          const restoredMap = new Map(
            p.restoredItems.map((it) => [it.item_id, it]),
          );
          return {
            ...prev,
            items: prev.items.map((it) => restoredMap.get(it.item_id) ?? it),
            documents: [p.creditNoteDoc, ...prev.documents],
            ledger: [p.ledgerEntry, ...prev.ledger],
            stockLedger: [...prev.stockLedger, ...p.stockMoves],
          };
        },
        `ออกใบลดหนี้อ้างอิง ${originalDocId} เรียบร้อย`,
        'documents:credit_note',
        'ออกใบลดหนี้ (CN)',
      );
      return plan !== null;
    },
    [runMutation],
  );

  const updateWhtCertStatus = useCallback(
    async (
      docId: string,
      received: boolean,
      certNo?: string,
    ): Promise<boolean> => {
      const updated = await runMutation(
        (adapter) => adapter.updateWhtCertStatus(docId, received, certNo),
        (nextDoc, prev) => ({
          ...prev,
          documents: prev.documents.map((d) =>
            d.doc_id === docId ? nextDoc : d,
          ),
        }),
        received
          ? `บันทึกได้รับ 50 ทวิ สำหรับ ${docId} แล้ว`
          : `เปลี่ยนสถานะ 50 ทวิ ${docId} เป็นรอเอกสาร`,
        'documents:credit_note',
        'อัปเดตสถานะใบหัก ณ ที่จ่าย 50 ทวิ',
      );
      return updated !== null;
    },
    [runMutation],
  );

  const cancelDocument = useCallback(
    async (docId: string): Promise<boolean> => {
      const cancelDate =
        storageMode === 'demo' && dataset.settings.demoAsOfDate
          ? dataset.settings.demoAsOfDate
          : getTodayYmd();
      const plan = await runMutation(
        (adapter) => adapter.cancelDocument(docId, cancelDate),
        (p, prev) => {
          const restoredMap = new Map(
            p.restoredItems.map((it) => [it.item_id, it]),
          );
          const reversedSet = new Set(p.reversedLedgerIds);
          return {
            ...prev,
            items: prev.items.map((it) => restoredMap.get(it.item_id) ?? it),
            documents: prev.documents.map((d) =>
              d.doc_id === docId ? p.updatedDoc : d,
            ),
            ledger: prev.ledger.filter((l) => !reversedSet.has(l.entry_id)),
            stockLedger: [...prev.stockLedger, ...p.compensatingStockMoves],
          };
        },
        `ยกเลิกเอกสาร ${docId} (และคืนสต็อกถ้ามี) เรียบร้อย`,
        'documents:cancel',
        'ยกเลิกเอกสาร',
      );
      return plan !== null;
    },
    [dataset.settings.demoAsOfDate, runMutation, storageMode],
  );

  const convertQtToInv = useCallback(
    async (qtDoc: BusinessDocument): Promise<BusinessDocument | null> => {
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
      const saved = await runMutation(
        (adapter) => adapter.saveDraftDocument(draftInv),
        (d, prev) => ({
          ...prev,
          documents: upsertById(prev.documents, d, (x) => x.doc_id, true),
        }),
        `แปลง ${qtDoc.doc_id} → ฉบับร่าง ${draftInv.doc_id} สำเร็จ`,
        'documents:draft',
        'แปลงใบเสนอราคาเป็นใบแจ้งหนี้',
      );
      return saved;
    },
    [
      dataset.documents,
      dataset.settings.businessMode,
      dataset.settings.demoAsOfDate,
      runMutation,
      storageMode,
    ],
  );

  const addLedgerEntry = useCallback(
    async (entry: LedgerEntry): Promise<boolean> => {
      const saved = await runMutation(
        (adapter) => adapter.addLedgerEntry(entry),
        (e, prev) => ({
          ...prev,
          ledger: upsertById(prev.ledger, e, (x) => x.entry_id, true),
        }),
        `บันทึกรายการบัญชี ${entry.entry_id} เรียบร้อย`,
        'ledger:write',
        'บันทึกรายจ่ายดำเนินงาน / ภาษีซื้อ',
      );
      return saved !== null;
    },
    [runMutation],
  );

  const deleteLedgerEntry = useCallback(
    async (entryId: string): Promise<boolean> => {
      const res = await runMutation(
        async (adapter) => {
          await adapter.deleteLedgerEntry(entryId);
          return entryId;
        },
        (id, prev) => ({
          ...prev,
          ledger: prev.ledger.filter((e) => e.entry_id !== id),
        }),
        `ลบรายการบัญชี ${entryId} แล้ว`,
        'ledger:delete',
        'ลบรายการบัญชี',
      );
      return res !== null;
    },
    [runMutation],
  );

  const importCustomers = useCallback(
    async (rows: Customer[]): Promise<number | null> => {
      const imported = await runMutation(
        (adapter) => adapter.importCustomers(rows),
        (upserted, prev) => {
          const map = new Map(prev.customers.map((c) => [c.customer_id, c]));
          for (const c of upserted) map.set(c.customer_id, c);
          return { ...prev, customers: Array.from(map.values()) };
        },
        `นำเข้าข้อมูลลูกค้า ${rows.length} รายการสำเร็จ`,
        'csv:import',
        'นำเข้าข้อมูลลูกค้าจาก CSV',
      );
      return imported ? imported.length : null;
    },
    [runMutation],
  );

  const importItems = useCallback(
    async (rows: Item[]): Promise<number | null> => {
      const imported = await runMutation(
        (adapter) => adapter.importItems(rows),
        (upserted, prev) => {
          const map = new Map(prev.items.map((it) => [it.item_id, it]));
          for (const it of upserted) map.set(it.item_id, it);
          return { ...prev, items: Array.from(map.values()) };
        },
        `นำเข้าสินค้า/บริการ ${rows.length} รายการ (คงสต็อกเดิมของ SKU เดิมไว้อย่างปลอดภัย)`,
        'csv:import',
        'นำเข้าข้อมูลสินค้า/บริการจาก CSV',
      );
      return imported ? imported.length : null;
    },
    [runMutation],
  );

  const importLedger = useCallback(
    async (rows: LedgerEntry[]): Promise<number | null> => {
      const imported = await runMutation(
        (adapter) => adapter.importLedger(rows),
        (upserted, prev) => {
          const map = new Map(prev.ledger.map((e) => [e.entry_id, e]));
          for (const e of upserted) map.set(e.entry_id, e);
          return { ...prev, ledger: Array.from(map.values()) };
        },
        `นำเข้ารายการบัญชี ${rows.length} รายการสำเร็จ`,
        'csv:import',
        'นำเข้าสมุดบัญชีจาก CSV',
      );
      return imported ? imported.length : null;
    },
    [runMutation],
  );

  const resetDemoToSeed = useCallback(async () => {
    const adapter = new LocalStorageAdapter(demoCase);
    const seed = getSeedDataset(demoCase);
    await adapter.replaceWithSeed(seed);
    setStorageModeState('demo');
    window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'demo');
    setDataset(seed);
    setPeriodFilter({ type: 'all' });
    notify(
      'success',
      demoCase === 'myShop'
        ? 'ล้างข้อมูลร้านของฉันเป็นค่าว่างเรียบร้อยแล้ว'
        : 'รีเซ็ตข้อมูลจำลองกลับเป็นค่าเริ่มต้นตรงตามคู่มือแล้ว',
    );
  }, [demoCase, notify]);

  const exportSnapshotJson = useCallback(() => {
    const current = dataset ?? getSeedDataset(demoCase);
    const workspace = storageMode === 'live' ? 'live' : demoCase;
    const filename = buildSnapshotFilename(storageMode, demoCase, getTodayYmd());
    const content = buildSnapshotJson(current, workspace);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', `ดาวน์โหลดไฟล์สำรอง ${filename} เรียบร้อยแล้ว`);
  }, [dataset, demoCase, notify, storageMode]);

  const restoreSnapshotJson = useCallback(
    async (rawJson: string): Promise<boolean> => {
      let snapshotDataset: SoloNexDataset;
      try {
        snapshotDataset = parseSnapshotJson(rawJson);
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์สำรอง JSON ได้',
        );
        return false;
      }

      if (!activeAdapter) {
        notify('error', 'กรุณาเข้าสู่ระบบ Firebase หรือสลับกลับ Demo Mode ก่อนกู้คืนข้อมูล');
        return false;
      }

      setMutating(true);
      try {
        assertPermission(activeRole, 'csv:import', 'กู้คืนข้อมูลจากไฟล์สำรอง JSON');
        const nextDataset: SoloNexDataset = {
          ...snapshotDataset,
          settings: {
            ...snapshotDataset.settings,
            updatedAt: new Date().toISOString(),
          },
        };
        await activeAdapter.replaceWithSeed(nextDataset);
        setDataset(nextDataset);
        setPeriodFilter({ type: 'all' });
        notify(
          'success',
          `กู้คืนข้อมูล "${nextDataset.settings.shopName}" สำเร็จ (${nextDataset.customers.length} ลูกค้า · ${nextDataset.items.length} สินค้า · ${nextDataset.documents.length} เอกสาร)`,
        );
        return true;
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'กู้คืนข้อมูลไม่สำเร็จ',
        );
        return false;
      } finally {
        setMutating(false);
      }
    },
    [activeAdapter, activeRole, notify],
  );

  const seedLiveCloudFromCase = useCallback(
    async (key: DemoCaseKey): Promise<boolean> => {
      const s = getFirebaseServices();
      if (!s || !authUser) {
        notify('error', 'กรุณาเชื่อมต่อและเข้าสู่ระบบ Firebase ก่อนอัปโหลด Seed');
        return false;
      }
      setMutating(true);
      try {
        assertPermission(activeRole, 'csv:import', 'อัปโหลดข้อมูลตัวอย่างขึ้น Cloud');
        const adapter = new FirestoreAdapter(
          s.db,
          authUser.uid,
          orgWorkspaceId || undefined,
        );
        const seed = getSeedDataset(key);
        // Strip demoAsOfDate so Live Cloud always uses today's real Bangkok date
        const { demoAsOfDate: _omit, ...liveBaseSettings } = seed.settings;
        const liveSeed: SoloNexDataset = {
          ...seed,
          settings: {
            ...liveBaseSettings,
            isTrainingMode: true,
            updatedAt: new Date().toISOString(),
          },
        };
        await adapter.replaceWithSeed(liveSeed);
        setStorageModeState('live');
        window.localStorage.setItem(STORAGE_MODE_PREF_KEY, 'live');
        setDataset(liveSeed);
        setPeriodFilter({ type: 'all' });
        const caseLabel =
          key === 'caseA' ? 'Case A' : key === 'caseB' ? 'Case B' : 'ร้านของฉัน (ว่าง)';
        notify(
          'success',
          `อัปโหลดข้อมูล ${caseLabel} ขึ้น Cloud Firestore สำเร็จ`,
        );
        return true;
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'อัปโหลด Seed ไม่สำเร็จ',
        );
        return false;
      } finally {
        setMutating(false);
      }
    },
    [activeRole, authUser, notify, orgWorkspaceId],
  );

  const value: SoloNexContextValue = {
    activePage,
    setActivePage,
    storageMode,
    setStorageMode,
    demoCase,
    switchDemoCase,
    dataset: dataset ?? createCaseASeed(),
    periodFilter,
    setPeriodFilter,
    availablePeriods,
    metrics,
    alerts,
    initialLoading,
    mutating,
    authReady,
    authUser,
    needsLiveAuth,
    firebaseConfigVersion,
    isLiveReady,
    activeRole,
    setPreviewRole,
    can,
    orgWorkspaceId,
    setOrgWorkspaceId,
    toast,
    dismissToast,
    notify,
    printTarget,
    triggerPrint,
    clearPrintTarget,
    printWhtEntry,
    triggerPrintWht,
    clearPrintWhtTarget,
    refreshFromStorage,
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
    deleteDraftDocument,
    submitDocument,
    cashSaleDocument,
    markDocumentPaid,
    recordPayment,
    issueCreditNote,
    updateWhtCertStatus,
    cancelDocument,
    convertQtToInv,
    addLedgerEntry,
    deleteLedgerEntry,
    importCustomers,
    importItems,
    importLedger,
    resetDemoToSeed,
    exportSnapshotJson,
    restoreSnapshotJson,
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
