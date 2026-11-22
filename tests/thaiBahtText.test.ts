import { describe, expect, it } from 'vitest';
import { toThaiBahtText } from '../src/domain/thaiBahtText';

describe('Thai BahtText Currency Formatter', () => {
  it('formats zero, single digits, tens (ยี่สิบ/สิบเอ็ด), and exact Baht integers', () => {
    expect(toThaiBahtText(0)).toBe('ศูนย์บาทถ้วน');
    expect(toThaiBahtText(1)).toBe('หนึ่งบาทถ้วน');
    expect(toThaiBahtText(11)).toBe('สิบเอ็ดบาทถ้วน');
    expect(toThaiBahtText(21)).toBe('ยี่สิบเอ็ดบาทถ้วน');
    expect(toThaiBahtText(101)).toBe('หนึ่งร้อยเอ็ดบาทถ้วน');
    expect(toThaiBahtText(15000)).toBe('หนึ่งหมื่นห้าพันบาทถ้วน');
    expect(toThaiBahtText(1800000)).toBe('หนึ่งล้านแปดแสนบาทถ้วน');
  });

  it('formats Satang decimals cleanly', () => {
    expect(toThaiBahtText(144630.5)).toBe(
      'หนึ่งแสนสี่หมื่นสี่พันหกร้อยสามสิบบาทห้าสิบสตางค์',
    );
    expect(toThaiBahtText(0.25)).toBe('ยี่สิบห้าสตางค์');
    expect(toThaiBahtText(1000001)).toBe('หนึ่งล้านเอ็ดบาทถ้วน');
  });
});
