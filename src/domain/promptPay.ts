// Pure TypeScript EMVCo Thai PromptPay QR Payload Generator (100% Client-Side / Offline)

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

export function crc16CcittFalse(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= (payload.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface PromptPayTarget {
  tag: '01' | '02' | '03';
  value: string;
}

export function normalizePromptPayTarget(rawId: string): PromptPayTarget {
  const digits = (rawId ?? '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) {
    return { tag: '01', value: `0066${digits.slice(1)}` };
  }
  if (digits.length === 11 && digits.startsWith('66')) {
    return { tag: '01', value: `00${digits}` };
  }
  if (digits.length === 13) {
    return { tag: '02', value: digits };
  }
  if (digits.length === 15) {
    return { tag: '03', value: digits };
  }
  throw new Error(
    `รหัส PromptPay "${rawId}" ไม่ถูกต้อง (รองรับเบอร์มือถือ 10 หลัก, เลขบัตร/ผู้เสียภาษี 13 หลัก หรือ e-Wallet 15 หลัก)`,
  );
}

export function generatePromptPayPayload(
  promptPayId: string,
  amount?: number,
): string {
  const target = normalizePromptPayTarget(promptPayId);
  const cleanAmount =
    amount !== undefined && Number.isFinite(amount) && amount > 0
      ? amount.toFixed(2)
      : null;

  const merchantInfo = [
    tlv('00', 'A000000677010111'),
    tlv(target.tag, target.value),
  ].join('');

  const fields = [
    tlv('00', '01'),
    tlv('01', cleanAmount ? '12' : '11'),
    tlv('29', merchantInfo),
    tlv('58', 'TH'),
    tlv('53', '764'),
  ];
  if (cleanAmount) {
    fields.push(tlv('54', cleanAmount));
  }

  const basePayload = `${fields.join('')}6304`;
  return `${basePayload}${crc16CcittFalse(basePayload)}`;
}

export function formatPromptPayDisplay(rawId: string): string {
  const digits = (rawId ?? '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 13) {
    return `${digits[0]}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits[12]}`;
  }
  return rawId.trim();
}
