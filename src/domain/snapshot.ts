import type { DemoCaseKey, SoloNexDataset, StorageMode } from '../types/solonexos';

export interface SoloNexSnapshotFile {
  app: 'SoloNexOS';
  version: 1;
  exportedAt: string;
  workspace: string;
  dataset: SoloNexDataset;
}

export function buildSnapshotFilename(
  storageMode: StorageMode,
  demoCase: DemoCaseKey,
  dateYmd: string,
): string {
  const workspace = storageMode === 'live' ? 'live' : demoCase;
  return `SoloNexOS_Backup_${workspace}_${dateYmd}.json`;
}

export function buildSnapshotJson(
  dataset: SoloNexDataset,
  workspace: string,
  exportedAt = new Date().toISOString(),
): string {
  const payload: SoloNexSnapshotFile = {
    app: 'SoloNexOS',
    version: 1,
    exportedAt,
    workspace,
    dataset,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSnapshotJson(rawJson: string): SoloNexDataset {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('ไฟล์ไม่ใช่รูปแบบ JSON ที่ถูกต้อง');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('โครงสร้างไฟล์สำรองไม่ถูกต้อง');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.app !== undefined && obj.app !== 'SoloNexOS') {
    throw new Error('ไฟล์นี้ไม่ใช่ไฟล์สำรองของ SoloNexOS');
  }
  const candidate = (obj.dataset && typeof obj.dataset === 'object'
    ? obj.dataset
    : obj) as Record<string, unknown>;

  const settings = candidate.settings as Record<string, unknown> | undefined;
  if (
    !settings ||
    typeof settings !== 'object' ||
    typeof settings.shopName !== 'string' ||
    !settings.shopName.trim()
  ) {
    throw new Error('ไม่พบข้อมูลการตั้งค่าร้านค้า (settings.shopName) ในไฟล์สำรอง');
  }

  const requiredArrays = [
    'customers',
    'items',
    'documents',
    'ledger',
    'stockLedger',
  ] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(candidate[key])) {
      throw new Error(`ไฟล์สำรองขาดตารางข้อมูล "${key}" หรือรูปแบบไม่ถูกต้อง`);
    }
  }

  return candidate as unknown as SoloNexDataset;
}
