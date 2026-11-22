import type { WorkspaceRole } from '../types/solonexos';

export type Permission =
  | 'settings:write'
  | 'team:manage'
  | 'customers:write'
  | 'items:write'
  | 'stock:adjust'
  | 'documents:draft'
  | 'documents:submit'
  | 'documents:payment'
  | 'documents:credit_note'
  | 'documents:cancel'
  | 'ledger:write'
  | 'ledger:delete'
  | 'tax:export'
  | 'csv:import'
  | 'erpnext:export';

export const ROLE_LABELS_TH: Record<WorkspaceRole, string> = {
  owner: 'เจ้าของกิจการ (Owner)',
  accountant: 'นักบัญชี / สำนักงานบัญชี (Accountant)',
  staff: 'พนักงานขาย / คลัง (Staff)',
  viewer: 'ผู้ตรวจสอบ / ดูอย่างเดียว (Viewer)',
};

export const ROLE_DESCRIPTIONS_TH: Record<WorkspaceRole, string> = {
  owner: 'สิทธิ์เต็มทุกโมดูล จัดการทีมงาน ยกเลิกบิล และตั้งค่าบริษัท/Firebase',
  accountant:
    'บันทึกบัญชีรายจ่าย ภาษีซื้อ ภ.พ.30 50 ทวิ รับชำระ/ออกใบลดหนี้ นำเข้า CSV และ Export ERPNext',
  staff:
    'จัดการลูกค้า สินค้า ปรับสต็อก สร้าง/Submit เอกสารขาย และรับชำระเงินหน้าร้าน (ห้ามลบรายการบัญชีหรือยกเลิกบิล)',
  viewer:
    'ดูแดชบอร์ด รายงานและส่งออกเอกสารภาษีเท่านั้น (Read-Only ไม่สามารถแก้ไขข้อมูล)',
};

export const PERMISSION_LABELS_TH: Record<Permission, string> = {
  'settings:write': 'ตั้งค่าข้อมูลกิจการ / VAT / ธนาคาร',
  'team:manage': 'จัดการสมาชิกทีมและสิทธิ์ RBAC',
  'customers:write': 'เพิ่ม/แก้ไขข้อมูลลูกค้า',
  'items:write': 'เพิ่ม/แก้ไขสินค้าและบริการ',
  'stock:adjust': 'ปรับยอดสต็อก IN/OUT',
  'documents:draft': 'สร้างและแก้ไขเอกสาร Draft (QT/INV)',
  'documents:submit': 'ยืนยันเอกสาร (Submit & ตัดสต็อก)',
  'documents:payment': 'บันทึกรับชำระ / มัดจำ (Partial & Paid)',
  'documents:credit_note': 'ออกใบลดหนี้ (CN) / อัปเดต 50 ทวิ',
  'documents:cancel': 'ยกเลิกเอกสาร (Cancel & คืนสต็อก)',
  'ledger:write': 'บันทึกรายจ่ายดำเนินงาน / ภาษีซื้อ',
  'ledger:delete': 'ลบรายการในสมุดบัญชีรายรับ-รายจ่าย',
  'tax:export': 'ดูและส่งออกรายงานภาษี (ภ.พ.30 / 50 ทวิ / ภ.ง.ด.)',
  'csv:import': 'นำเข้าไฟล์ CSV (Seed / Restore)',
  'erpnext:export': 'ส่งออกชุดย้ายข้อมูล ERPNext v15',
};

export const ALL_PERMISSIONS: readonly Permission[] = [
  'settings:write',
  'team:manage',
  'customers:write',
  'items:write',
  'stock:adjust',
  'documents:draft',
  'documents:submit',
  'documents:payment',
  'documents:credit_note',
  'documents:cancel',
  'ledger:write',
  'ledger:delete',
  'tax:export',
  'csv:import',
  'erpnext:export',
];

export const ROLE_PERMISSIONS: Record<WorkspaceRole, readonly Permission[]> = {
  owner: [...ALL_PERMISSIONS],
  accountant: [
    'documents:payment',
    'documents:credit_note',
    'ledger:write',
    'ledger:delete',
    'tax:export',
    'csv:import',
    'erpnext:export',
  ],
  staff: [
    'customers:write',
    'items:write',
    'stock:adjust',
    'documents:draft',
    'documents:submit',
    'documents:payment',
  ],
  viewer: ['tax:export'],
};

const PERMISSION_SETS: Record<WorkspaceRole, ReadonlySet<Permission>> = {
  owner: new Set(ROLE_PERMISSIONS.owner),
  accountant: new Set(ROLE_PERMISSIONS.accountant),
  staff: new Set(ROLE_PERMISSIONS.staff),
  viewer: new Set(ROLE_PERMISSIONS.viewer),
};

export function hasPermission(
  role: WorkspaceRole,
  permission: Permission,
): boolean {
  return PERMISSION_SETS[role]?.has(permission) ?? false;
}

export function listRolePermissions(role: WorkspaceRole): Permission[] {
  return [...(ROLE_PERMISSIONS[role] ?? [])];
}

export function assertPermission(
  role: WorkspaceRole,
  permission: Permission,
  actionLabel?: string,
): void {
  if (!hasPermission(role, permission)) {
    const roleLabel = ROLE_LABELS_TH[role] ?? role;
    const actionDesc = actionLabel || PERMISSION_LABELS_TH[permission] || permission;
    throw new Error(
      `สิทธิ์ไม่เพียงพอ: บทบาท "${roleLabel}" ไม่ได้รับอนุญาตให้${actionDesc}`,
    );
  }
}
