import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSnapshotFilename,
  buildSnapshotJson,
  parseSnapshotJson,
} from '../src/domain/snapshot';
import { createBlankShopSeed, getSeedDataset } from '../src/seed';
import { LocalStorageAdapter } from '../src/services/localStorageAdapter';

describe('myShop blank workspace & JSON snapshot backup/restore', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates a clean blank shop dataset with zero mock records and no demoAsOfDate', () => {
    const blank = createBlankShopSeed();
    expect(blank.settings.shopName).toBe('ร้านของฉัน (SoloNexOS)');
    expect(blank.settings.demoAsOfDate).toBeUndefined();
    expect(blank.customers).toEqual([]);
    expect(blank.items).toEqual([]);
    expect(blank.documents).toEqual([]);
    expect(blank.ledger).toEqual([]);
    expect(blank.stockLedger).toEqual([]);

    const viaFactory = getSeedDataset('myShop');
    expect(viaFactory.customers).toHaveLength(0);
    expect(viaFactory.documents).toHaveLength(0);
  });

  it('isolates myShop localStorage from caseA and caseB', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });

    const adapterA = new LocalStorageAdapter('caseA');
    const adapterMy = new LocalStorageAdapter('myShop');

    const dataA = await adapterA.loadAll();
    const dataMy = await adapterMy.loadAll();

    expect(dataA.customers.length).toBeGreaterThan(0);
    expect(dataMy.customers).toHaveLength(0);
    expect(store.has('solonexos_demo_caseA_v1')).toBe(true);
    expect(store.has('solonexos_demo_myShop_v1')).toBe(true);

    await adapterMy.upsertCustomer({
      customer_id: 'C-001',
      name: 'ลูกค้าทดสอบจริง',
      customer_type: 'SME',
      phone: '0812345678',
      email: '',
      province: 'ขอนแก่น',
      tax_id: '0405560000123',
      notes: '',
    });

    const afterAddA = await adapterA.loadAll();
    expect(afterAddA.customers.some((c) => c.customer_id === 'C-001')).toBe(false);

    await adapterMy.replaceWithSeed(createBlankShopSeed());
    const afterResetMy = await adapterMy.loadAll();
    expect(afterResetMy.customers).toHaveLength(0);
    expect((await adapterA.loadAll()).customers.length).toBeGreaterThan(0);
  });

  it('round-trips JSON snapshot files and rejects invalid payloads', () => {
    const original = getSeedDataset('caseB');
    const filename = buildSnapshotFilename('demo', 'myShop', '2027-02-01');
    expect(filename).toBe('SoloNexOS_Backup_myShop_2027-02-01.json');

    const raw = buildSnapshotJson(original, 'caseB', '2027-02-01T10:00:00.000Z');
    const restored = parseSnapshotJson(raw);
    expect(restored.settings.shopName).toBe(original.settings.shopName);
    expect(restored.documents.length).toBe(original.documents.length);
    expect(restored.stockLedger.length).toBe(original.stockLedger.length);

    expect(() => parseSnapshotJson('not-json')).toThrow();
    expect(() => parseSnapshotJson(JSON.stringify({ app: 'OtherApp' }))).toThrow();
    expect(() =>
      parseSnapshotJson(
        JSON.stringify({
          app: 'SoloNexOS',
          dataset: { settings: { shopName: 'Test' }, customers: [] },
        }),
      ),
    ).toThrow();
  });
});
