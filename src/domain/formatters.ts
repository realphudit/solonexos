export function formatThb(value: number, decimals = 2): string {
  const num = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatInt(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('th-TH', {
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatThaiDate(ymd: string): string {
  if (!ymd) return '-';
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const [y, m, d] = parts;
  const beYear = Number.parseInt(y, 10) + 543;
  return `${d}/${m}/${Number.isNaN(beYear) ? y : beYear}`;
}
