import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertPermission,
  hasPermission,
  listRolePermissions,
} from '../src/domain/rbac';
import { sanitizeSettingsForFirestore } from '../src/services/firestoreAdapter';
import { createCaseASeed } from '../src/seed';

describe('Multi-User RBAC & Firestore Organization Security Rules', () => {
  it('enforces exact capability boundaries across Owner, Accountant, Staff & Viewer', () => {
    // Owner has full access
    expect(listRolePermissions('owner').length).toBe(15);
    expect(hasPermission('owner', 'documents:cancel')).toBe(true);
    expect(hasPermission('owner', 'settings:write')).toBe(true);

    // Accountant: tax/ledger/payment/CN/CSV/ERPNext OK, no stock/settings/cancel
    expect(hasPermission('accountant', 'tax:export')).toBe(true);
    expect(hasPermission('accountant', 'ledger:write')).toBe(true);
    expect(hasPermission('accountant', 'erpnext:export')).toBe(true);
    expect(hasPermission('accountant', 'stock:adjust')).toBe(false);
    expect(() =>
      assertPermission('accountant', 'documents:cancel', 'ยกเลิกบิล'),
    ).toThrow(/นักบัญชี.*ไม่ได้รับอนุญาต/);

    // Staff: sales & inventory OK, no ledger/tax/cancel/ERPNext export
    expect(hasPermission('staff', 'documents:draft')).toBe(true);
    expect(hasPermission('staff', 'documents:submit')).toBe(true);
    expect(hasPermission('staff', 'stock:adjust')).toBe(true);
    expect(hasPermission('staff', 'ledger:delete')).toBe(false);
    expect(hasPermission('staff', 'documents:cancel')).toBe(false);

    // Viewer: read + tax export only
    expect(hasPermission('viewer', 'tax:export')).toBe(true);
    expect(hasPermission('viewer', 'documents:draft')).toBe(false);
    expect(() =>
      assertPermission('viewer', 'settings:write', 'แก้ไขข้อมูลร้านค้า'),
    ).toThrow(/Viewer.*แก้ไขข้อมูลร้านค้า/);
  });

  it('keeps strict uid isolation + orgs/{orgId} RBAC + append-only stock_ledger in firestore.rules', () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf8',
    );
    expect(rules).toContain('match /users/{userId}');
    expect(rules).toContain('match /orgs/{orgId}');
    expect(rules).toContain('function isOrgMember(orgId)');
    expect(rules).toContain('function canWriteOrgSales(orgId)');
    expect(rules).toContain('function canWriteOrgFinance(orgId)');
    expect(rules).toContain('allow update: if false;');
    expect(rules).toContain("request.resource.data.type == 'INCOME'");
    expect(rules).toContain("request.resource.data.direction == 'IN'");
    expect(rules).not.toMatch(/^\s*allow read, write: if true;/m);
  });

  it('restricts non-Draft document and stock_ledger deletion to training mode in firestore.rules', () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf8',
    );
    expect(rules).toContain('function isUserTrainingMode(userId)');
    expect(rules).toContain('function isOrgTrainingMode(orgId)');
    expect(rules).toContain("!('isTrainingMode' in data) || data.isTrainingMode is bool");
    expect(rules).toContain(
      "allow delete: if isOwner(userId) && (resource.data.status == 'Draft' || isUserTrainingMode(userId));",
    );
    expect(rules).toContain(
      "allow delete: if isOrgOwner(orgId) && (resource.data.status == 'Draft' || isOrgTrainingMode(orgId));",
    );
    expect(rules).toContain(
      'allow delete: if isOwner(userId) && isUserTrainingMode(userId);',
    );
    expect(rules).toContain(
      'allow delete: if isOrgOwner(orgId) && isOrgTrainingMode(orgId);',
    );
  });

  it('preserves isTrainingMode as an explicit boolean in sanitizeSettingsForFirestore', () => {
    const base = createCaseASeed().settings;
    expect(sanitizeSettingsForFirestore({ ...base, isTrainingMode: true }).isTrainingMode).toBe(true);
    expect(sanitizeSettingsForFirestore({ ...base, isTrainingMode: false }).isTrainingMode).toBe(false);
    expect(sanitizeSettingsForFirestore({ ...base, isTrainingMode: undefined }).isTrainingMode).toBe(false);
  });
});
