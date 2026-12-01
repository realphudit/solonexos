import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Lock, X } from 'lucide-react';
import { SoloNexProvider, useSoloNex } from './context/SoloNexContext';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { LegalDisclaimerFooter } from './components/layout/LegalDisclaimerFooter';
import { PrintDocumentView } from './components/documents/PrintDocumentView';
import { Print50TawiView } from './components/tax/Print50TawiView';
import { DashboardPage } from './pages/DashboardPage';
import { CustomersPage } from './pages/CustomersPage';
import { ItemsPage } from './pages/ItemsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { LedgerPage } from './pages/LedgerPage';
import { TaxCenterPage } from './pages/TaxCenterPage';
import { CsvBridgePage } from './pages/CsvBridgePage';
import { SettingsPage } from './pages/SettingsPage';

const AppShell: React.FC = () => {
  const {
    activePage,
    setActivePage,
    dataset,
    initialLoading,
    needsLiveAuth,
    toast,
    dismissToast,
    printTarget,
    clearPrintTarget,
    printWhtEntry,
    clearPrintWhtTarget,
  } = useSoloNex();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      clearPrintTarget();
      clearPrintWhtTarget();
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, [clearPrintTarget, clearPrintWhtTarget]);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'customers':
        return <CustomersPage />;
      case 'items':
        return <ItemsPage />;
      case 'documents':
        return <DocumentsPage />;
      case 'ledger':
        return <LedgerPage />;
      case 'tax-center':
        return <TaxCenterPage />;
      case 'csv-bridge':
        return <CsvBridgePage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  return (
    <>
      <div className="no-print min-h-screen flex bg-slate-50">
        {/* Desktop Sidebar */}
        <div className="hidden lg:block">
          <Sidebar />
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-50">
              <Sidebar onNavigate={() => setMobileMenuOpen(false)} />
            </div>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          <Topbar
            onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
          />

          <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-4">
            {needsLiveAuth && activePage !== 'settings' && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    คุณอยู่ในโหมด <strong>Live Firebase</strong> แต่ยังไม่ได้เข้าสู่ระบบ — ระบบจะยังไม่บันทึกข้อมูลจนกว่าจะ Sign-In เพื่อความปลอดภัย
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage('settings')}
                  className="px-3 py-1.5 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-dark"
                >
                  ไปหน้าเข้าสู่ระบบ
                </button>
              </div>
            )}

            {initialLoading ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                กำลังโหลดข้อมูล SoloNexOS...
              </div>
            ) : (
              renderPage()
            )}
            <LegalDisclaimerFooter />
          </main>
        </div>
      </div>

      {/* Print Portal (A4 Portrait Sarabun) */}
      <PrintDocumentView
        doc={printTarget}
        settings={dataset.settings}
        customers={dataset.customers}
      />
      <Print50TawiView
        entry={printWhtEntry}
        settings={dataset.settings}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${
              toast.type === 'error'
                ? 'bg-rose-900 text-white border-rose-700'
                : toast.type === 'success'
                  ? 'bg-emerald-900 text-white border-emerald-700'
                  : 'bg-brand-navy text-white border-slate-700'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            ) : toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{toast.message}</span>
            <button
              type="button"
              onClick={dismissToast}
              className="text-white/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export function App() {
  return (
    <SoloNexProvider>
      <AppShell />
    </SoloNexProvider>
  );
}

export default App;
