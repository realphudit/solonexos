import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createCaseASeed, createCaseBSeed } from '../src/seed';
import { FirestoreAdapter } from '../src/services/firestoreAdapter';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST;

function parseEmulatorHost(raw: string): { host: string; port: number } {
  const [host, portStr] = raw.split(':');
  return { host: host || '127.0.0.1', port: Number(portStr) || 8080 };
}

describe.runIf(Boolean(EMULATOR_HOST))(
  'Firestore Security Rules Functional Tests (Emulator)',
  () => {
    let testEnv: RulesTestEnvironment;

    beforeAll(async () => {
      const { host, port } = parseEmulatorHost(EMULATOR_HOST!);
      const rules = fs.readFileSync(
        path.resolve(process.cwd(), 'firestore.rules'),
        'utf8',
      );
      testEnv = await initializeTestEnvironment({
        projectId: 'solonexos-rules-test',
        firestore: { host, port, rules },
      });
    });

    beforeEach(async () => {
      await testEnv.clearFirestore();
    });

    afterAll(async () => {
      await testEnv.cleanup();
    });

    it('blocks deleting Submitted/Paid documents and stock_ledger when isTrainingMode is false, while allowing Draft deletion', async () => {
      const uid = 'owner-prod';
      const caseB = createCaseBSeed();
      const draftDoc = {
        ...caseB.documents[0],
        doc_id: 'INV-DRAFT-01',
        status: 'Draft',
      };
      const submittedDoc = caseB.documents.find((d) => d.status === 'Submitted')!;
      const paidDoc = caseB.documents.find((d) => d.status === 'Paid')!;
      const stockMove = caseB.stockLedger[0];

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await setDoc(doc(adminDb, 'users', uid, 'settings', 'profile'), {
          shopName: 'Prod Shop',
          businessMode: 'retail',
          isTrainingMode: false,
        });
        await setDoc(doc(adminDb, 'users', uid, 'documents', draftDoc.doc_id), draftDoc);
        await setDoc(
          doc(adminDb, 'users', uid, 'documents', submittedDoc.doc_id),
          submittedDoc,
        );
        await setDoc(doc(adminDb, 'users', uid, 'documents', paidDoc.doc_id), paidDoc);
        await setDoc(
          doc(adminDb, 'users', uid, 'stock_ledger', stockMove.move_id),
          stockMove,
        );
      });

      const ownerDb = testEnv.authenticatedContext(uid).firestore();

      await assertSucceeds(
        deleteDoc(doc(ownerDb, 'users', uid, 'documents', draftDoc.doc_id)),
      );
      await assertFails(
        deleteDoc(doc(ownerDb, 'users', uid, 'documents', submittedDoc.doc_id)),
      );
      await assertFails(
        deleteDoc(doc(ownerDb, 'users', uid, 'documents', paidDoc.doc_id)),
      );
      await assertFails(
        deleteDoc(doc(ownerDb, 'users', uid, 'stock_ledger', stockMove.move_id)),
      );
    });

    it('allows FirestoreAdapter.replaceWithSeed() to clear Submitted/Paid docs & stock_ledger when isTrainingMode is true, then re-locks after saveSettings(isTrainingMode: false)', async () => {
      const uid = 'owner-train';
      const caseA = createCaseASeed();
      const caseB = createCaseBSeed();

      // Seed existing production-like data (contains Submitted/Paid docs) with isTrainingMode: false
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await setDoc(doc(adminDb, 'users', uid, 'settings', 'profile'), {
          shopName: 'Existing Live Shop',
          businessMode: 'service',
          isTrainingMode: false,
        });
        for (const d of caseA.documents) {
          await setDoc(doc(adminDb, 'users', uid, 'documents', d.doc_id), d);
        }
      });

      const ownerDb = testEnv.authenticatedContext(uid).firestore();
      const adapter = new FirestoreAdapter(ownerDb as unknown as Firestore, uid);

      // Upload Case B seed in training mode (must write isTrainingMode: true first, then delete Case A Submitted/Paid docs)
      const { demoAsOfDate: _omit, ...baseSettings } = caseB.settings;
      await adapter.replaceWithSeed({
        ...caseB,
        settings: {
          ...baseSettings,
          isTrainingMode: true,
        },
      });

      const profileSnap = await getDoc(
        doc(ownerDb, 'users', uid, 'settings', 'profile'),
      );
      expect(profileSnap.exists()).toBe(true);
      expect(profileSnap.data()?.isTrainingMode).toBe(true);

      // Confirm old Case A doc was deleted and Case B Paid doc exists
      const oldCaseADoc = await getDoc(
        doc(ownerDb, 'users', uid, 'documents', caseA.documents[0].doc_id),
      );
      expect(oldCaseADoc.exists()).toBe(false);

      const paidDoc = caseB.documents.find((d) => d.status === 'Paid')!;
      const stockMove = caseB.stockLedger[0];
      expect(
        (await getDoc(doc(ownerDb, 'users', uid, 'documents', paidDoc.doc_id))).exists(),
      ).toBe(true);

      // Exit training mode via saveSettings (simulates "เริ่มใช้งานจริง" button)
      await adapter.saveSettings({
        ...baseSettings,
        isTrainingMode: false,
      });

      const updatedProfile = await getDoc(
        doc(ownerDb, 'users', uid, 'settings', 'profile'),
      );
      expect(updatedProfile.data()?.isTrainingMode).toBe(false);

      // Now non-Draft docs and stock_ledger must be locked again
      await assertFails(
        deleteDoc(doc(ownerDb, 'users', uid, 'documents', paidDoc.doc_id)),
      );
      await assertFails(
        deleteDoc(doc(ownerDb, 'users', uid, 'stock_ledger', stockMove.move_id)),
      );
    });

    it('enforces Draft-only / training-mode delete rules on orgs/{orgId} workspaces', async () => {
      const orgId = 'org-1';
      const ownerUid = 'org-owner-1';
      const caseB = createCaseBSeed();
      const paidDoc = caseB.documents.find((d) => d.status === 'Paid')!;
      const stockMove = caseB.stockLedger[0];

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await setDoc(doc(adminDb, 'orgs', orgId), { ownerUid });
        await setDoc(doc(adminDb, 'orgs', orgId, 'members', ownerUid), {
          role: 'owner',
        });
        await setDoc(doc(adminDb, 'orgs', orgId, 'settings', 'profile'), {
          shopName: 'Org Prod Shop',
          businessMode: 'retail',
          isTrainingMode: false,
        });
        await setDoc(
          doc(adminDb, 'orgs', orgId, 'documents', paidDoc.doc_id),
          paidDoc,
        );
        await setDoc(
          doc(adminDb, 'orgs', orgId, 'stock_ledger', stockMove.move_id),
          stockMove,
        );
      });

      const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();

      // Blocked when isTrainingMode is false
      await assertFails(
        deleteDoc(doc(ownerDb, 'orgs', orgId, 'documents', paidDoc.doc_id)),
      );
      await assertFails(
        deleteDoc(doc(ownerDb, 'orgs', orgId, 'stock_ledger', stockMove.move_id)),
      );

      // Allowed when owner enables training mode
      await assertSucceeds(
        setDoc(doc(ownerDb, 'orgs', orgId, 'settings', 'profile'), {
          shopName: 'Org Prod Shop',
          businessMode: 'retail',
          isTrainingMode: true,
        }),
      );
      await assertSucceeds(
        deleteDoc(doc(ownerDb, 'orgs', orgId, 'documents', paidDoc.doc_id)),
      );
      await assertSucceeds(
        deleteDoc(doc(ownerDb, 'orgs', orgId, 'stock_ledger', stockMove.move_id)),
      );
    });

    it('denies non-Draft deletes cleanly when legacy settings/profile omits isTrainingMode', async () => {
      const uid = 'owner-legacy';
      const caseA = createCaseASeed();
      const paidDoc = caseA.documents.find((d) => d.status === 'Paid')!;

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await setDoc(doc(adminDb, 'users', uid, 'settings', 'profile'), {
          shopName: 'Legacy Shop',
          businessMode: 'service',
        });
        await setDoc(doc(adminDb, 'users', uid, 'documents', paidDoc.doc_id), paidDoc);
      });

      const ownerDb = testEnv.authenticatedContext(uid).firestore();
      await assertFails(
        deleteDoc(doc(ownerDb, 'users', uid, 'documents', paidDoc.doc_id)),
      );
    });
  },
);
