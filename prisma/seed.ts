import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // ── 권한 ──
  const permissionKeys = [
    { key: 'WARD_REQUEST_CREATE', description: '물품신청 생성' },
    { key: 'WARD_REQUEST_VIEW_ALL', description: '전체 신청 조회' },
    { key: 'APPROVAL_DECIDE', description: '승인/반려 결정' },
    { key: 'PO_CREATE', description: '발주서 생성' },
    { key: 'PO_SEND', description: '발주서 발송' },
    { key: 'STOCK_IN_EXECUTE', description: '입하 처리' },
    { key: 'STOCK_OUT_EXECUTE', description: '불출 처리' },
    { key: 'INVENTORY_VIEW', description: '재고 조회' },
    { key: 'INVENTORY_WRITE', description: '재고 수정' },
    { key: 'MASTER_WRITE', description: '마스터 데이터 수정' },
    { key: 'BASELINE_WRITE', description: '사용기준선 수정' },
    { key: 'STATS_WRITE', description: '통계 수정' },
    { key: 'ACCOUNTING_VIEW', description: '회계 조회' },
    { key: 'AUDIT_VIEW', description: '감사로그 조회' },
    { key: 'USER_MANAGE', description: '사용자 관리' },
    { key: 'SYSTEM_ADMIN', description: '시스템 관리자' },
    { key: 'PATIENT_MANAGE', description: '환자 관리' },
    { key: 'REPAIR_MANAGE', description: '수리 관리' },
    { key: 'ALERT_VIEW', description: '알림/추천 조회' },
    { key: 'ALERT_MANAGE', description: '발주추천 승인/반려, 이상사용 해소' },
  ];

  const permissions: Record<string, string> = {};
  for (const p of permissionKeys) {
    const perm = await prisma.permission.upsert({
      where: { key: p.key },
      update: {},
      create: { key: p.key, description: p.description },
    });
    permissions[p.key] = perm.id;
  }
  console.log(`  Permissions: ${permissionKeys.length}`);

  // ── 역할 ──
  const adminRole = await prisma.role.upsert({
    where: { name: '관리자' },
    update: {},
    create: { name: '관리자', description: '전체 권한' },
  });
  const userRole = await prisma.role.upsert({
    where: { name: '사용자' },
    update: {},
    create: { name: '사용자', description: '신청/조회 권한' },
  });
  const viewerRole = await prisma.role.upsert({
    where: { name: '조회자' },
    update: {},
    create: { name: '조회자', description: '통계/알림 조회' },
  });

  // 관리자: 전체 권한
  for (const key of Object.keys(permissions)) {
    await prisma.rolePermission.upsert({
      where: { role_id_permission_id: { role_id: adminRole.id, permission_id: permissions[key] } },
      update: {},
      create: { role_id: adminRole.id, permission_id: permissions[key] },
    });
  }

  // 사용자: 기본 권한
  const userPermKeys = [
    'WARD_REQUEST_CREATE', 'INVENTORY_VIEW', 'ALERT_VIEW', 'PATIENT_MANAGE',
  ];
  for (const key of userPermKeys) {
    await prisma.rolePermission.upsert({
      where: { role_id_permission_id: { role_id: userRole.id, permission_id: permissions[key] } },
      update: {},
      create: { role_id: userRole.id, permission_id: permissions[key] },
    });
  }

  // 조회자: 조회 권한
  const viewerPermKeys = ['INVENTORY_VIEW', 'ACCOUNTING_VIEW', 'ALERT_VIEW'];
  for (const key of viewerPermKeys) {
    await prisma.rolePermission.upsert({
      where: { role_id_permission_id: { role_id: viewerRole.id, permission_id: permissions[key] } },
      update: {},
      create: { role_id: viewerRole.id, permission_id: permissions[key] },
    });
  }
  console.log('  Roles: 3 (관리자, 사용자, 조회자)');

  // ── 부서 ──
  const deptData = [
    // 최상위
    { code: 'NURSING', name: '간호부', module_id: 'nursing', parent_code: null },
    { code: 'CLINICAL', name: '진료부', module_id: null, parent_code: null },
    { code: 'ADMIN', name: '관리부', module_id: null, parent_code: null },
    { code: 'WAREHOUSE', name: '중앙창고', module_id: 'chongmu-module', parent_code: null },
    // 간호부 하위
    { code: 'WARD2', name: '2병동', module_id: 'nursing', parent_code: 'NURSING' },
    { code: 'WARD3', name: '3병동', module_id: 'nursing', parent_code: 'NURSING' },
    { code: 'WARD4', name: '4병동', module_id: 'nursing', parent_code: 'NURSING' },
    { code: 'WARD5', name: '5병동', module_id: 'nursing', parent_code: 'NURSING' },
    { code: 'WARD6', name: '6병동', module_id: 'nursing', parent_code: 'NURSING' },
    { code: 'WARD7', name: '7병동', module_id: 'nursing', parent_code: 'NURSING' },
    { code: 'WARD8', name: '8병동', module_id: 'nursing', parent_code: 'NURSING' },
    { code: 'NURSE_ADMIN', name: '간호행정실', module_id: 'nursing', parent_code: 'NURSING' },
    // 진료부 하위
    { code: 'PT', name: '물리치료실', module_id: null, parent_code: 'CLINICAL' },
    { code: 'OT', name: '작업치료실', module_id: null, parent_code: 'CLINICAL' },
    { code: 'PHARMACY', name: '약국', module_id: null, parent_code: 'CLINICAL' },
    { code: 'MEDICAL_AFFAIRS', name: '의무과', module_id: null, parent_code: 'CLINICAL' },
    // 관리부 하위
    { code: 'CHONGMU', name: '총무구매', module_id: 'chongmu-module', parent_code: 'ADMIN' },
    { code: 'WONMU', name: '원무과', module_id: null, parent_code: 'ADMIN' },
    { code: 'MGMT', name: '관리과', module_id: null, parent_code: 'ADMIN' },
  ];

  const deptMap: Record<string, string> = {};
  // 최상위 부서 먼저
  for (const d of deptData.filter((x) => !x.parent_code)) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: {},
      create: { code: d.code, name: d.name, module_id: d.module_id },
    });
    deptMap[d.code] = dept.id;
  }
  // 하위 부서
  for (const d of deptData.filter((x) => x.parent_code)) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: {},
      create: {
        code: d.code,
        name: d.name,
        module_id: d.module_id,
        parent_id: deptMap[d.parent_code!],
      },
    });
    deptMap[d.code] = dept.id;
  }
  console.log(`  Departments: ${deptData.length}`);

  // ── 사용자 ──
  const hash = await bcrypt.hash('admin1234', 12);
  const wardHash = await bcrypt.hash('ward1234', 12);
  const chongmuHash = await bcrypt.hash('chongmu1234', 12);
  const directorHash = await bcrypt.hash('director1234', 12);

  const userData = [
    { username: 'admin', display_name: '시스템관리자', dept: 'CHONGMU', password: hash, role: adminRole.id },
    { username: 'director', display_name: '원장', dept: 'ADMIN', password: directorHash, role: viewerRole.id },
    { username: 'chongmu', display_name: '총무담당자', dept: 'CHONGMU', password: chongmuHash, role: adminRole.id },
    { username: 'ward2', display_name: '2병동 담당', dept: 'WARD2', password: wardHash, role: userRole.id },
    { username: 'ward3', display_name: '3병동 담당', dept: 'WARD3', password: wardHash, role: userRole.id },
    { username: 'ward4', display_name: '4병동 담당', dept: 'WARD4', password: wardHash, role: userRole.id },
    { username: 'ward5', display_name: '5병동 담당', dept: 'WARD5', password: wardHash, role: userRole.id },
    { username: 'ward6', display_name: '6병동 담당', dept: 'WARD6', password: wardHash, role: userRole.id },
    { username: 'ward7', display_name: '7병동 담당', dept: 'WARD7', password: wardHash, role: userRole.id },
    { username: 'ward8', display_name: '8병동 담당', dept: 'WARD8', password: wardHash, role: userRole.id },
  ];

  for (const u of userData) {
    const user = await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        username: u.username,
        display_name: u.display_name,
        password_hash: u.password,
        department_id: deptMap[u.dept],
      },
    });
    await prisma.userRole.upsert({
      where: { user_id_role_id: { user_id: user.id, role_id: u.role } },
      update: {},
      create: { user_id: user.id, role_id: u.role },
    });
  }
  console.log(`  Users: ${userData.length}`);

  // ── 재고위치 ──
  const locations = [
    { code: 'WH-MAIN', name: '총무구매 창고', dept: 'WAREHOUSE' },
    { code: 'WH-WARD2', name: '2병동 비품실', dept: 'WARD2' },
    { code: 'WH-WARD3', name: '3병동 비품실', dept: 'WARD3' },
    { code: 'WH-WARD4', name: '4병동 비품실', dept: 'WARD4' },
    { code: 'WH-WARD5', name: '5병동 비품실', dept: 'WARD5' },
    { code: 'WH-WARD6', name: '6병동 비품실', dept: 'WARD6' },
    { code: 'WH-WARD7', name: '7병동 비품실', dept: 'WARD7' },
    { code: 'WH-WARD8', name: '8병동 비품실', dept: 'WARD8' },
  ];

  for (const loc of locations) {
    await prisma.inventoryLocation.upsert({
      where: { code: loc.code },
      update: {},
      create: { code: loc.code, name: loc.name, department_id: deptMap[loc.dept] },
    });
  }
  console.log(`  Inventory Locations: ${locations.length}`);

  // ── 앱 설정 ──
  const settings = [
    { key: 'HOSPITAL_NAME', value: '샘플병원', description: '병원명' },
    { key: 'PATIENT_DATA_RETENTION_YEARS', value: '5', description: '퇴원환자 데이터 보존기간(년)' },
    { key: 'BACKUP_RETENTION_DAYS', value: '30', description: '백업 보존기간(일)' },
    { key: 'PATIENT_NAME_MASKING', value: 'false', description: '환자명 마스킹 여부' },
  ];

  for (const s of settings) {
    await prisma.appSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }
  console.log(`  App Settings: ${settings.length}`);

  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
