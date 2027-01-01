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

    it('allows atomic cashSaleDocument() with internal_notes for both owner (users/{uid}) and org staff (orgs/{orgId}), and rejects non-string internal_notes', async () => {
      const uid = 'owner-cash';
      const orgId = 'org-cash';
      const staffUid = 'staff-cash-1';
      const caseB = createCaseBSeed();
      const itemSku = caseB.items.find((i) => i.item_id === 'SKU-04')!;

      // 1. User-scoped owner atomic cash sale
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await setDoc(doc(adminDb, 'users', uid, 'items', itemSku.item_id), itemSku);
      });
      const ownerDb = testEnv.authenticatedContext(uid).firestore();
      const ownerAdapter = new FirestoreAdapter(
        ownerDb as unknown as Firestore,
        uid,
      );

      const draftInv = {
        ...caseB.documents[0],
        doc_id: 'ORD-CASH-01',
        doc_type: 'INV' as const,
        date: '2027-02-05',
        due_date: '2027-02-05',
        items: [
          {
            item_id: itemSku.item_id,
            item_name: itemSku.name,
            qty: 2,
            unit_price: itemSku.selling_price,
            cost_price: itemSku.cost_price,
            line_total: itemSku.selling_price * 2,
          },
        ],
        gross_amount: itemSku.selling_price * 2,
        wht_rate: 0,
        wht_amount: 0,
        net_receivable: itemSku.selling_price * 2,
        status: 'Draft' as const,
        paid_date: '',
        stock_deducted: false,
        notes: 'ขอบคุณที่อุดหนุน',
        internal_notes: 'ส่วนลดพิเศษภายในร้าน',
      };

      const ownerCashPlan = await ownerAdapter.cashSaleDocument(draftInv, {
        date: '2027-02-05',
        method: 'เงินสด',
      });
      expect(ownerCashPlan.updatedDoc.status).toBe('Paid');
      expect(ownerCashPlan.updatedDoc.internal_notes).toBe('ส่วนลดพิเศษภายในร้าน');
      expect(ownerCashPlan.updatedItems[0].current_stock).toBe(
        itemSku.current_stock - 2,
      );
      expect(ownerCashPlan.ledgerEntry.status).toBe('Paid');

      // Firestore rules must reject non-string internal_notes
      await assertFails(
        setDoc(doc(ownerDb, 'users', uid, 'documents', 'ORD-BAD-NOTES'), {
          ...draftInv,
          doc_id: 'ORD-BAD-NOTES',
          internal_notes: 12345,
        }),
      );

      // 2. Org-scoped staff atomic cash sale
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await setDoc(doc(adminDb, 'orgs', orgId), { ownerUid: 'org-owner-cash' });
        await setDoc(doc(adminDb, 'orgs', orgId, 'members', staffUid), {
          role: 'staff',
        });
        await setDoc(
          doc(adminDb, 'orgs', orgId, 'items', itemSku.item_id),
          itemSku,
        );
      });

      const staffDb = testEnv.authenticatedContext(staffUid).firestore();
      const staffAdapter = new FirestoreAdapter(
        staffDb as unknown as Firestore,
        staffUid,
        orgId,
      );
      const staffCashPlan = await staffAdapter.cashSaleDocument(
        {
          ...draftInv,
          doc_id: 'ORD-ORG-CASH-01',
        },
        {
          date: '2027-02-05',
          method: 'โอนบัญชี / PromptPay',
        },
      );
      expect(staffCashPlan.updatedDoc.status).toBe('Paid');
      expect(staffCashPlan.updatedDoc.internal_notes).toBe('ส่วนลดพิเศษภายในร้าน');
      expect(staffCashPlan.ledgerEntry.status).toBe('Paid');

      const savedStaffDoc = await getDoc(
        doc(staffDb, 'orgs', orgId, 'documents', 'ORD-ORG-CASH-01'),
      );
      expect(savedStaffDoc.exists()).toBe(true);
      expect(savedStaffDoc.data()?.status).toBe('Paid');
    });

    it('validates unified Customer/Vendor contact_role and address in firestore.rules', async () => {
      const uid = 'owner-contacts';
      const ownerDb = testEnv.authenticatedContext(uid).firestore();

      await assertSucceeds(
        setDoc(doc(ownerDb, 'users', uid, 'customers', 'VEND-01'), {
          customer_id: 'VEND-01',
          name: 'บริษัท พาร์ทเนอร์ จำกัด',
          customer_type: 'B2B',
          contact_role: 'vendor',
          phone: '02-111-2222',
          email: '',
          province: 'กรุงเทพฯ',
          tax_id: '0105560000111',
          branch_code: '00000',
          address: '999 ถนนรัชดาภิเษก กรุงเทพฯ',
          notes: '',
        }),
      );

      await assertSucceeds(
        setDoc(doc(ownerDb, 'users', uid, 'customers', 'CUST-BOTH-01'), {
          customer_id: 'CUST-BOTH-01',
          name: 'คู่ค้า สองบทบาท',
          customer_type: 'SME',
          contact_role: 'both',
          phone: '',
          email: '',
          province: 'ขอนแก่น',
          tax_id: '',
          notes: '',
        }),
      );

      await assertFails(
        setDoc(doc(ownerDb, 'users', uid, 'customers', 'VEND-BAD-ROLE'), {
          customer_id: 'VEND-BAD-ROLE',
          name: 'Invalid Role',
          customer_type: 'SME',
          contact_role: 'admin',
        }),
      );

      await assertFails(
        setDoc(doc(ownerDb, 'users', uid, 'customers', 'VEND-BAD-ADDR'), {
          customer_id: 'VEND-BAD-ADDR',
          name: 'Invalid Address',
          customer_type: 'SME',
          contact_role: 'vendor',
          address: 12345,
        }),
      );
    });

    it('validates document discount fields and vat_price_mode in firestore.rules', async () => {
      const uid = 'owner-discount-vat';
      const caseA = createCaseASeed();
      const baseDoc = {
        ...caseA.documents[0],
        doc_id: 'INV-DISC-RULES-01',
        status: 'Draft',
        subtotal_before_discount: 10000,
        discount_type: 'percent',
        discount_value: 10,
        discount_amount: 1000,
        gross_amount: 9000,
        vat_rate: 0.07,
        vat_price_mode: 'included',
        vat_amount: 588.79,
        grand_total: 9000,
        wht_rate: 0.03,
        wht_amount: 270,
        net_receivable: 8730,
      };

      const ownerDb = testEnv.authenticatedContext(uid).firestore();

      await assertSucceeds(
        setDoc(doc(ownerDb, 'users', uid, 'documents', baseDoc.doc_id), baseDoc),
      );

      await assertFails(
        setDoc(doc(ownerDb, 'users', uid, 'documents', 'INV-BAD-DISC'), {
          ...baseDoc,
          doc_id: 'INV-BAD-DISC',
          discount_type: 'coupon',
        }),
      );

      await assertFails(
        setDoc(doc(ownerDb, 'users', uid, 'documents', 'INV-BAD-VATMODE'), {
          ...baseDoc,
          doc_id: 'INV-BAD-VATMODE',
          vat_price_mode: 'custom',
        }),
      );
    });

    it('commits stock intake + purchase expense/VAT atomically for owner, and enforces RBAC on org staff', async () => {
      const uid = 'owner-stk-exp';
      const orgId = 'org-stk-exp';
      const staffUid = 'staff-stk-exp';
      const caseB = createCaseBSeed();
      const itemSku = caseB.items.find((i) => i.item_id === 'SKU-02')!;

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await setDoc(doc(adminDb, 'users', uid, 'items', itemSku.item_id), itemSku);
        await setDoc(doc(adminDb, 'orgs', orgId), { ownerUid: 'owner-org' });
        await setDoc(doc(adminDb, 'orgs', orgId, 'members', staffUid), {
          role: 'staff',
        });
        await setDoc(
          doc(adminDb, 'orgs', orgId, 'items', itemSku.item_id),
          itemSku,
        );
      });

      const ownerDb = testEnv.authenticatedContext(uid).firestore();
      const ownerAdapter = new FirestoreAdapter(
        ownerDb as unknown as Firestore,
        uid,
      );

      const plan = await ownerAdapter.adjustStock(
        itemSku.item_id,
        'IN',
        25,
        '2027-02-12',
        'รับเข้าจากโรงงาน + บิลภาษีซื้อ',
        {
          amount: 2000,
          vatAmount: 140,
          taxInvoiceNo: 'TIV-STK-001',
          vendorName: 'บจก. ซัพพลายเออร์',
          vendorTaxId: '0105560000999',
        },
      );

      expect(plan.updatedItem.current_stock).toBe(itemSku.current_stock + 25);
      expect(plan.ledgerEntry).toBeDefined();
      expect(plan.ledgerEntry?.amount).toBe(2000);
      expect(plan.ledgerEntry?.vat_amount).toBe(140);

      const savedLedger = await getDoc(
        doc(ownerDb, 'users', uid, 'ledger', plan.ledgerEntry!.entry_id),
      );
      expect(savedLedger.exists()).toBe(true);
      expect(savedLedger.data()?.type).toBe('EXPENSE');

      // Org staff can adjust stock alone, but firestore.rules blocks writing EXPENSE ledger entries directly
      const staffDb = testEnv.authenticatedContext(staffUid).firestore();
      const staffAdapter = new FirestoreAdapter(
        staffDb as unknown as Firestore,
        staffUid,
        orgId,
      );

      const staffStockOnly = await staffAdapter.adjustStock(
        itemSku.item_id,
        'IN',
        5,
        '2027-02-12',
        'เติมสต็อกหน้าร้าน',
      );
      expect(staffStockOnly.updatedItem.current_stock).toBe(
        itemSku.current_stock + 5,
      );

      await expect(
        staffAdapter.adjustStock(
          itemSku.item_id,
          'IN',
          5,
          '2027-02-12',
          'ลองลงรายจ่ายด้วย staff',
          { amount: 500 },
        ),
      ).rejects.toThrow();
    });
  },
);
