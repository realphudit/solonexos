import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import {
  formatPromptPayDisplay,
  generatePromptPayPayload,
} from '../../domain/promptPay';

interface PromptPayQrCardProps {
  promptPayId?: string;
  amount?: number;
  sizePx?: number;
}

export const PromptPayQrCard: React.FC<PromptPayQrCardProps> = ({
  promptPayId,
  amount,
  sizePx = 112,
}) => {
  const result = useMemo(() => {
    const clean = (promptPayId ?? '').trim();
    if (!clean) return null;
    try {
      const payload = generatePromptPayPayload(clean, amount);
      const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
      const count = qr.modules.size;
      const cells: string[] = [];
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (qr.modules.get(r, c)) {
            cells.push(`M${c},${r}h1v1h-1z`);
          }
        }
      }
      return {
        error: null,
        count,
        pathData: cells.join(''),
        displayId: formatPromptPayDisplay(clean),
      };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'รหัส PromptPay ไม่ถูกต้อง',
        count: 0,
        pathData: '',
        displayId: clean,
      };
    }
  }, [promptPayId, amount]);

  if (!result) return null;

  if (result.error) {
    return (
      <div className="p-2 rounded border border-rose-200 bg-rose-50 text-[11px] text-rose-700">
        {result.error}
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center p-2 rounded-lg border border-slate-300 bg-white">
      <div className="text-[10px] font-bold text-brand-navy tracking-wide mb-1">
        THAI QR / PROMPTPAY
      </div>
      <svg
        width={sizePx}
        height={sizePx}
        viewBox={`-2 -2 ${result.count + 4} ${result.count + 4}`}
        shapeRendering="crispEdges"
        aria-label={`PromptPay QR ${result.displayId}`}
      >
        <rect
          x={-2}
          y={-2}
          width={result.count + 4}
          height={result.count + 4}
          fill="#ffffff"
        />
        <path d={result.pathData} fill="#0f172a" />
      </svg>
      <div className="mt-1 text-[10px] font-mono text-slate-600">
        {result.displayId}
      </div>
    </div>
  );
};
