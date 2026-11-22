const THAI_NUMBERS = [
  'ศูนย์',
  'หนึ่ง',
  'สอง',
  'สาม',
  'สี่',
  'ห้า',
  'หก',
  'เจ็ด',
  'แปด',
  'เก้า',
];
const THAI_UNITS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

function readChunk(digits: string, hasHigherChunks: boolean): string {
  const trimmed = digits.replace(/^0+/, '');
  if (!trimmed) return '';

  let result = '';
  const len = trimmed.length;
  const hasPreceding = len > 1 || hasHigherChunks;

  for (let i = 0; i < len; i += 1) {
    const digit = Number.parseInt(trimmed[i], 10);
    const pos = len - i - 1;
    if (digit === 0) continue;

    if (pos === 0 && digit === 1 && hasPreceding) {
      result += 'เอ็ด';
    } else if (pos === 1 && digit === 2) {
      result += 'ยี่';
    } else if (pos === 1 && digit === 1) {
      // Omit 'หนึ่ง' before 'สิบ'
    } else {
      result += THAI_NUMBERS[digit];
    }
    result += THAI_UNITS[pos];
  }
  return result;
}

function readIntegerThai(intStr: string): string {
  const cleaned = intStr.replace(/^0+/, '');
  if (!cleaned) return 'ศูนย์';

  const chunks: string[] = [];
  for (let end = cleaned.length; end > 0; end -= 6) {
    const start = Math.max(0, end - 6);
    chunks.unshift(cleaned.slice(start, end));
  }

  return chunks
    .map((chunk, idx) => {
      const text = readChunk(chunk, idx > 0);
      if (!text) return '';
      const millionsRemaining = chunks.length - idx - 1;
      return text + 'ล้าน'.repeat(millionsRemaining);
    })
    .join('');
}

export function toThaiBahtText(amount: number): string {
  if (!Number.isFinite(amount)) return 'ศูนย์บาทถ้วน';
  const negative = amount < 0;
  const abs = Math.abs(amount);
  const [bahtPart, satangPart] = abs.toFixed(2).split('.');

  if (bahtPart === '0' && satangPart === '00') {
    return 'ศูนย์บาทถ้วน';
  }

  let output = negative ? 'ลบ' : '';
  if (bahtPart !== '0') {
    output += `${readIntegerThai(bahtPart)}บาท`;
  }

  if (satangPart === '00') {
    output += 'ถ้วน';
  } else {
    output += `${readIntegerThai(satangPart)}สตางค์`;
  }
  return output;
}
