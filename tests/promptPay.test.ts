import { describe, expect, it } from 'vitest';
import {
  crc16CcittFalse,
  formatPromptPayDisplay,
  generatePromptPayPayload,
  normalizePromptPayTarget,
} from '../src/domain/promptPay';

describe('EMVCo Thai PromptPay QR Payload (100% Client-Side)', () => {
  it('computes standard CRC-16/CCITT-FALSE checksum ("123456789" -> "29B1")', () => {
    expect(crc16CcittFalse('123456789')).toBe('29B1');
  });

  it('normalizes 10-digit mobile, 66-prefixed mobile, 13-digit Tax ID, and 15-digit e-Wallet', () => {
    expect(normalizePromptPayTarget('081-234-5678')).toEqual({
      tag: '01',
      value: '0066812345678',
    });
    expect(normalizePromptPayTarget('66812345678')).toEqual({
      tag: '01',
      value: '0066812345678',
    });
    expect(normalizePromptPayTarget('1-4099-00123-45-6')).toEqual({
      tag: '02',
      value: '1409900123456',
    });
    expect(normalizePromptPayTarget('123456789012345')).toEqual({
      tag: '03',
      value: '123456789012345',
    });
  });

  it('generates valid static QR payload (no amount, tag 01=11) with valid trailing CRC16', () => {
    const payload = generatePromptPayPayload('081-234-5678');
    expect(payload.startsWith('000201010211')).toBe(true);
    expect(payload).toContain('29370016A00000067701011101130066812345678');
    expect(payload).toContain('5802TH53037646304');
    expect(payload).not.toContain('5408');

    const bodyWithCrcPrefix = payload.slice(0, -4);
    const actualCrc = payload.slice(-4);
    expect(actualCrc).toBe(crc16CcittFalse(bodyWithCrcPrefix));

    // Zero or negative amounts fall back to static QR
    expect(generatePromptPayPayload('0812345678', 0)).toBe(payload);
    expect(generatePromptPayPayload('0812345678', -50)).toBe(payload);
  });

  it('generates valid dynamic QR payload (exact THB amount, tag 01=12) with valid CRC16', () => {
    const payload = generatePromptPayPayload('0812345678', 14550);
    expect(payload.startsWith('000201010212')).toBe(true);
    expect(payload).toContain('5802TH5303764540814550.006304');

    const bodyWithCrcPrefix = payload.slice(0, -4);
    const actualCrc = payload.slice(-4);
    expect(actualCrc).toBe(crc16CcittFalse(bodyWithCrcPrefix));
  });

  it('rejects invalid PromptPay IDs and formats display strings cleanly', () => {
    expect(() => normalizePromptPayTarget('12345')).toThrow(
      /รหัส PromptPay "12345" ไม่ถูกต้อง/,
    );
    expect(() => generatePromptPayPayload('')).toThrow(/ไม่ถูกต้อง/);

    expect(formatPromptPayDisplay('0812345678')).toBe('081-234-5678');
    expect(formatPromptPayDisplay('1409900123456')).toBe('1-4099-00123-45-6');
  });
});
