import type { DemoCaseKey, SoloNexDataset } from '../types/solonexos';
import { createCaseASeed } from './caseA';
import { createCaseBSeed } from './caseB';

export { createCaseASeed } from './caseA';
export { createCaseBSeed } from './caseB';

export function getSeedDataset(caseKey: DemoCaseKey): SoloNexDataset {
  return caseKey === 'caseB' ? createCaseBSeed() : createCaseASeed();
}
