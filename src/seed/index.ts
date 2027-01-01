import type { DemoCaseKey, SoloNexDataset } from '../types/solonexos';
import { createCaseASeed } from './caseA';
import { createCaseBSeed } from './caseB';

export { createCaseASeed } from './caseA';
export { createCaseBSeed } from './caseB';

export function createBlankShopSeed(): SoloNexDataset {
  return {
    settings: {
      shopName: 'ร้านของฉัน (SoloNexOS)',
      ownerName: '',
      businessMode: 'service',
      taxId: '',
      address: '',
      phone: '',
      defaultWhtRate: 3,
      vatRegistered: false,
      branchCode: '00000',
      enableOutboundWht: false,
      bankName: '',
      bankAccountNo: '',
      bankAccountName: '',
      promptPayId: '',
      updatedAt: new Date().toISOString(),
    },
    customers: [],
    items: [],
    documents: [],
    ledger: [],
    stockLedger: [],
  };
}

export function getSeedDataset(caseKey: DemoCaseKey): SoloNexDataset {
  if (caseKey === 'caseB') return createCaseBSeed();
  if (caseKey === 'myShop') return createBlankShopSeed();
  return createCaseASeed();
}
