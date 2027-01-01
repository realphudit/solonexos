import React from 'react';
import {
  BookMarked,
  BookOpen,
  Calculator,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Package,
  Settings,
  Users,
  Briefcase,
  ShoppingBag,
} from 'lucide-react';
import { useSoloNex } from '../../context/SoloNexContext';
import type { NavPage } from '../../types/solonexos';

interface NavItem {
  id: NavPage;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const Sidebar: React.FC<{ onNavigate?: () => void }> = ({
  onNavigate,
}) => {
  const { activePage, setActivePage, dataset, alerts } = useSoloNex();
  const isService = dataset.settings.businessMode === 'service';

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'แดชบอร์ดภาพรวม',
      sublabel: 'KPI, VAT 1.8M & ความเสี่ยง',
      icon: LayoutDashboard,
    },
    {
      id: 'customers',
      label: 'ลูกค้าและช่องทางขาย',
      sublabel: `CRM (${dataset.customers.length})`,
      icon: Users,
    },
    {
      id: 'items',
      label: isService ? 'แพ็กเกจบริการ' : 'สินค้าและสต็อกคงเหลือ',
      sublabel: isService
        ? `Service (${dataset.items.length})`
        : `Inventory (${dataset.items.length})`,
      icon: isService ? Briefcase : Package,
    },
    {
      id: 'documents',
      label: isService ? 'ใบเสนอราคา / ใบแจ้งหนี้' : 'ออเดอร์ / ใบแจ้งหนี้',
      sublabel: `QT / INV (${dataset.documents.length})`,
      icon: FileText,
    },
    {
      id: 'ledger',
      label: 'บัญชีรายรับ-รายจ่าย',
      sublabel: `WHT & OpEx (${dataset.ledger.length})`,
      icon: BookOpen,
    },
    {
      id: 'tax-center',
      label: 'ศูนย์ภาษี & e-Tax',
      sublabel: 'ภ.พ.30 · 50 ทวิ · ภ.ง.ด.90/94',
      icon: Calculator,
    },
    {
      id: 'csv-bridge',
      label: '1-Click CSV Bridge',
      sublabel: 'เชื่อม Google Sheets (UTF-8 BOM)',
      icon: FileSpreadsheet,
    },
    {
      id: 'settings',
      label: 'ตั้งค่า & Firebase Spark',
      sublabel: 'โหมดธุรกิจ & Cloud Sync',
      icon: Settings,
    },
  ];

  const handleSelect = (id: NavPage) => {
    setActivePage(id);
    onNavigate?.();
  };

  return (
    <aside className="no-print w-64 shrink-0 bg-brand-navy text-white flex flex-col min-h-screen">
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-brand-emerald flex items-center justify-center font-heading font-bold text-lg text-white shadow">
            N
          </div>
          <div>
            <div className="font-heading font-bold text-lg tracking-tight leading-none">
              SoloNexOS
            </div>
            <div className="text-[11px] text-emerald-300 mt-1">
              Solo Operating System &amp; Mini ERP
            </div>
          </div>
        </div>

        <div className="mt-4 px-3 py-2 rounded-lg bg-white/10 text-xs flex items-center gap-2">
          {isService ? (
            <Briefcase className="w-4 h-4 text-emerald-300 shrink-0" />
          ) : (
            <ShoppingBag className="w-4 h-4 text-amber-300 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="font-semibold truncate">
              {dataset.settings.shopName}
            </div>
            <div className="text-[11px] text-slate-300">
              {isService ? 'โหมด: งานบริการ (Service)' : 'โหมด: ค้าปลีก/สต็อก (Retail)'}
            </div>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          const showBadge =
            (item.id === 'dashboard' && alerts.totalAlertCount > 0) ||
            (item.id === 'items' && !isService && alerts.lowStockItems.length > 0);
          const badgeVal =
            item.id === 'dashboard'
              ? alerts.totalAlertCount
              : alerts.lowStockItems.length;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition ${
                isActive
                  ? 'bg-brand-emerald text-white shadow-sm'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight truncate">
                    {item.label}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isActive ? 'text-emerald-100' : 'text-slate-400'
                    }`}
                  >
                    {item.sublabel}
                  </div>
                </div>
              </div>
              {showBadge && (
                <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white">
                  {badgeVal}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-3 pb-3">
        <a
          href="https://realphudit.github.io/solonexos/docs/"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/10 hover:bg-brand-emerald/25 border border-white/15 text-white transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BookMarked className="w-4 h-4 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold leading-tight truncate">
                คู่มือใช้งานฉบับเต็ม
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                วิธีติดตั้ง · ภาษี · Firebase Spark
              </div>
            </div>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-emerald-300 shrink-0 ml-2" />
        </a>
      </div>

      <div className="p-4 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
        <div className="font-semibold text-emerald-300">
          Firebase Spark Plan Ready
        </div>
        <div>Client-Side Transaction &amp; Print PDF (Zero Credit Card)</div>
      </div>
    </aside>
  );
};
