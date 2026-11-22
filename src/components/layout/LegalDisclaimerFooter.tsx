import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const MANDATORY_DISCLAIMER_TEXT =
  'หมายเหตุ: ข้อมูลการคำนวณภาษี ภ.ง.ด. / ภาษีหัก ณ ที่จ่าย / เกณฑ์ VAT 1.8 ล้านบาทในระบบ SoloNexOS เป็นเพียงการประมาณการเบื้องต้นเพื่อช่วยตัดสินใจทางธุรกิจ ไม่ถือเป็นคำปรึกษาทางกฎหมายหรือภาษี โปรดตรวจสอบกับนักบัญชีหรือกรมสรรพากรทุกครั้งก่อนยื่นแบบ';

export const LegalDisclaimerFooter: React.FC = () => {
  return (
    <footer className="no-print mt-8 border-t border-slate-200 bg-white/90 px-4 py-3 text-xs text-slate-600 rounded-xl shadow-sm">
      <div className="flex items-start gap-2.5 max-w-6xl mx-auto">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-slate-700">{MANDATORY_DISCLAIMER_TEXT}</p>
          <p className="mt-1 text-[11px] text-slate-400">
            SoloNexOS — Solo Operating System &amp; Mini ERP (Clean-Room Architecture · Firebase Spark Plan 100% Free Tier)
          </p>
        </div>
      </div>
    </footer>
  );
};
