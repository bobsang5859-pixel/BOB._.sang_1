import { prisma } from '../index';

interface MenuConfig {
  key: string;
  label: string;
  requiredPermission?: string;
  moduleRestriction?: string[];
}

const MENU_DEFINITIONS: MenuConfig[] = [
  { key: 'dashboard', label: '대시보드' },
  { key: 'requests', label: '물품신청', requiredPermission: 'WARD_REQUEST_CREATE' },
  { key: 'approvals', label: '승인관리', requiredPermission: 'APPROVAL_DECIDE' },
  { key: 'purchase', label: '발주관리', requiredPermission: 'PO_CREATE', moduleRestriction: ['chongmu-module'] },
  { key: 'receipts', label: '입하관리', requiredPermission: 'STOCK_IN_EXECUTE', moduleRestriction: ['chongmu-module'] },
  { key: 'inventory', label: '재고관리', requiredPermission: 'INVENTORY_VIEW' },
  { key: 'stockout', label: '불출관리', requiredPermission: 'STOCK_OUT_EXECUTE', moduleRestriction: ['chongmu-module'] },
  { key: 'patients', label: '환자관리', requiredPermission: 'PATIENT_MANAGE', moduleRestriction: ['nursing'] },
  { key: 'equipment', label: '비품관리', requiredPermission: 'REPAIR_MANAGE' },
  { key: 'alerts', label: '알림/추천', requiredPermission: 'ALERT_VIEW' },
  { key: 'stats', label: '통계', requiredPermission: 'ACCOUNTING_VIEW' },
  { key: 'audit', label: '감사로그', requiredPermission: 'AUDIT_VIEW' },
  { key: 'system', label: '시스템', requiredPermission: 'SYSTEM_ADMIN' },
  { key: 'users', label: '사용자관리', requiredPermission: 'USER_MANAGE' },
  { key: 'masters', label: '마스터관리', requiredPermission: 'MASTER_WRITE' },
];

export async function getAccessibleMenus(
  userId: string,
  permissions: string[],
  departmentModuleId?: string | null,
  menuOverrides?: string[] | null,
): Promise<string[]> {
  const isAdmin = permissions.includes('SYSTEM_ADMIN');

  const accessible = MENU_DEFINITIONS.filter((menu) => {
    // Override: explicit menu list
    if (menuOverrides && menuOverrides.length > 0) {
      return menuOverrides.includes(menu.key);
    }

    // Admin sees everything
    if (isAdmin) return true;

    // Check permission
    if (menu.requiredPermission && !permissions.includes(menu.requiredPermission)) {
      return false;
    }

    // Check module restriction
    if (menu.moduleRestriction && departmentModuleId) {
      if (!menu.moduleRestriction.includes(departmentModuleId)) {
        return false;
      }
    }

    return true;
  });

  return accessible.map((m) => m.key);
}

export function getMenuDefinitions() {
  return MENU_DEFINITIONS;
}
