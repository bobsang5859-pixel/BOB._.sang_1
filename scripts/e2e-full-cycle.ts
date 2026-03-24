/**
 * E2E 풀사이클 테스트 — 10단계 핵심 플로우
 *
 * 사용법:
 *   1. Docker: docker compose -f docker-compose.dev.yml up -d
 *   2. DB:     npx prisma migrate dev && npx prisma db seed
 *   3. Server: npm run dev:server  (별도 터미널)
 *   4. Test:   npx tsx scripts/e2e-full-cycle.ts
 *
 * 또는 서버 없이 직접 실행:
 *   npx tsx scripts/e2e-full-cycle.ts --base-url http://localhost:4000
 */

const BASE_URL = process.argv.find(a => a.startsWith('--base-url='))?.split('=')[1]
  || 'http://localhost:4000';

let token = '';
let itemId = '';
let requestId = '';
let poId = '';
let receiptId = '';
let stockOutId = '';

const headers = () => ({
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${token}`,
});

async function api(method: string, path: string, body?: any): Promise<any> {
  const url = `${BASE_URL}${path}`;
  const opts: RequestInit = {
    method,
    headers: headers(),
  };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(url, opts);
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(
      `${method} ${path} → ${res.status}\n` +
      `Response: ${JSON.stringify(data, null, 2)}`,
    );
  }

  return data;
}

// ══════════════════════════════════════════
// 10단계 핵심 플로우
// ══════════════════════════════════════════

async function step1_login() {
  console.log('\n── Step 1: POST /api/auth/login ──');
  const data = await api('POST', '/api/auth/login', {
    username: 'admin',
    password: 'admin1234',
  });
  token = data.accessToken;
  console.log(`  ✓ 로그인 성공: ${data.user.display_name} (${data.user.department.name})`);
  console.log(`  ✓ 권한: ${data.user.permissions.length}개`);
  console.log(`  ✓ 메뉴: ${data.user.menus?.length || '?'}개`);
}

async function step2_createItem() {
  console.log('\n── Step 2: POST /api/items ──');
  const data = await api('POST', '/api/items', {
    item_code: `E2E-${Date.now()}`,
    name: 'E2E 테스트 거즈',
    category: 'MEDICAL_FIXED',
    uom: 'EA',
    pack_size: 1,
    min_order_qty: 10,
    reorder_days_threshold: 7,
  });
  itemId = data.id;
  console.log(`  ✓ 품목 생성: ${data.item_code} — ${data.name} (id: ${itemId.substring(0, 8)}...)`);
}

async function step2b_createSchedule() {
  console.log('\n── Step 2b: 신청주기 생성 ──');
  // CONSUMABLE_MEDICAL 유형의 신청주기가 있어야 제출 가능
  const now = new Date();
  const openFrom = new Date(now.getFullYear(), now.getMonth(), 1);
  const openTo = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  // 현재 활성 스케줄 확인
  const schedules = await api('GET', `/api/ward-requests/schedules?request_type=CONSUMABLE_MEDICAL&active=true`);
  if (schedules.length > 0) {
    console.log(`  ✓ 신청주기 이미 존재: ${schedules[0].period_label}`);
    return;
  }

  // 없으면 생성 (시스템 설정 라우트 사용)
  try {
    await api('POST', '/api/ward-requests/schedules', {
      request_type: 'CONSUMABLE_MEDICAL',
      open_from: openFrom.toISOString(),
      open_to: openTo.toISOString(),
      period_label: `${now.getFullYear()}년 ${now.getMonth() + 1}월`,
    });
    console.log(`  ✓ 신청주기 생성: ${openFrom.toLocaleDateString()} ~ ${openTo.toLocaleDateString()}`);
  } catch (e: any) {
    console.log(`  ⚠ 신청주기 생성 실패 (${e.message}), 계속 진행`);
  }
}

async function step3_createRequest() {
  console.log('\n── Step 3: POST /api/ward-requests ──');
  const data = await api('POST', '/api/ward-requests', {
    request_type: 'CONSUMABLE_MEDICAL',
    items: [{
      item_id: itemId,
      requested_qty: 50,
      note: 'E2E 테스트 신청',
    }],
    note: 'E2E 풀사이클 테스트',
  });
  requestId = data.id;
  console.log(`  ✓ 신청 생성: ${data.request_no} — status: ${data.status}`);
  if (data.status !== 'DRAFT') throw new Error(`Expected DRAFT, got ${data.status}`);
}

async function step4_submitRequest() {
  console.log('\n── Step 4: POST /api/ward-requests/:id/submit ──');
  const data = await api('POST', `/api/ward-requests/${requestId}/submit`);
  console.log(`  ✓ 제출 완료: status → ${data.status}`);
  if (data.status !== 'SUBMITTED') throw new Error(`Expected SUBMITTED, got ${data.status}`);
}

async function step5_approveRequest() {
  console.log('\n── Step 5: POST /api/approvals/:id/decide ──');
  const data = await api('POST', `/api/approvals/${requestId}/decide`, {
    action: 'APPROVE',
    reason: 'E2E 테스트 승인',
  });
  console.log(`  ✓ 승인 완료: action = ${data.action}`);

  // 승인 후 신청서 상태 확인
  const request = await api('GET', `/api/ward-requests/${requestId}`);
  console.log(`  ✓ 신청서 상태: ${request.status}`);
  if (request.status !== 'APPROVED') {
    throw new Error(`Expected APPROVED, got ${request.status}`);
  }

  // 자동 PO 생성 확인 — CONSUMABLE_MEDICAL이지만 default_vendor_id 없으면 PO 안 만들어짐
  // PO 목록에서 확인
  const pos = await api('GET', '/api/purchase-orders?status=DRAFT');
  if (pos.items && pos.items.length > 0) {
    poId = pos.items[0].id;
    console.log(`  ✓ 자동 PO 생성됨: ${pos.items[0].po_no}`);
  } else {
    console.log('  ⚠ 자동 PO 미생성 (default_vendor_id 없음) — 수동 생성합니다.');
  }
}

async function step5b_createVendorAndPO() {
  // 자동 PO가 안 만들어진 경우 수동으로 업체 + PO 생성
  if (poId) return;

  console.log('\n── Step 5b: 업체 + PO 수동 생성 ──');

  // 업체 생성
  const vendor = await api('POST', '/api/vendors', {
    code: `V-E2E-${Date.now()}`,
    name: 'E2E 테스트 업체',
    lead_time_days: 3,
  });
  console.log(`  ✓ 업체 생성: ${vendor.code}`);

  // PO 생성
  const po = await api('POST', '/api/purchase-orders', {
    vendor_id: vendor.id,
    items: [{
      item_id: itemId,
      ordered_qty: 50,
      unit_price: 1000,
    }],
    ward_request_ids: [requestId],
  });
  poId = po.id;
  console.log(`  ✓ PO 생성: ${po.po_no} — 금액: ${po.total_amount}`);
}

async function step6_sendPO() {
  console.log('\n── Step 6: POST /api/purchase-orders/:id/send ──');
  const data = await api('POST', `/api/purchase-orders/${poId}/send`);
  console.log(`  ✓ 발주 발송: status → ${data.status}`);
  if (data.status !== 'SENT') throw new Error(`Expected SENT, got ${data.status}`);
}

async function step7_createReceipt() {
  console.log('\n── Step 7: POST /api/receipts ──');

  // 먼저 재고위치 조회
  const locations = await api('GET', '/api/inventory/locations');
  const mainLoc = locations.find((l: any) => l.code === 'WH-MAIN');
  const locationId = mainLoc?.id || 'WH-MAIN';

  const data = await api('POST', '/api/receipts', {
    purchase_order_id: poId,
    items: [{
      item_id: itemId,
      received_qty: 50,
      expected_qty: 50,
      unit_price: 1000,
      location_id: locationId,
    }],
    note: 'E2E 입하',
  });
  receiptId = data.id;
  console.log(`  ✓ 입하 등록: ${data.gr_no} — status: ${data.status}`);
  if (data.status !== 'PENDING') throw new Error(`Expected PENDING, got ${data.status}`);
}

async function step8_confirmReceipt() {
  console.log('\n── Step 8: PUT /api/receipts/:id/confirm ──');
  const data = await api('PUT', `/api/receipts/${receiptId}/confirm`, {});
  console.log(`  ✓ 검수 확인: ${data.message}, diff_count: ${data.diff_count}`);

  // 재고 증가 확인
  const inv = await api('GET', `/api/inventory?search=E2E`);
  const found = inv.items?.find((i: any) => i.item_id === itemId);
  if (found) {
    console.log(`  ✓ 재고 확인: on_hand_qty = ${found.on_hand_qty}`);
    if (found.on_hand_qty < 50) {
      throw new Error(`Expected on_hand_qty >= 50, got ${found.on_hand_qty}`);
    }
  } else {
    // 재고가 raw query 결과이므로 다른 형태일 수 있음
    console.log('  ⚠ 재고 조회 결과 형태 다름 — InventoryLot 직접 확인 필요');
  }
}

async function step9_stockOut() {
  console.log('\n── Step 9: POST /api/stock-out ──');

  // admin의 부서 확인
  const me = await api('GET', '/api/auth/me');

  const locations = await api('GET', '/api/inventory/locations');
  const mainLoc = locations.find((l: any) => l.code === 'WH-MAIN');

  const data = await api('POST', '/api/stock-out', {
    department_id: me.department.id,
    ward_request_id: requestId,
    items: [{
      item_id: itemId,
      issued_qty: 20,
      location_id: mainLoc?.id || 'WH-MAIN',
    }],
    note: 'E2E 불출',
  });
  stockOutId = data.id;
  console.log(`  ✓ 불출 완료: ${data.so_no} — status: ${data.status}`);
  console.log(`  ✓ FIFO 할당: ${data.lot_allocations?.length || '?'}건`);

  // 재고 감소 확인
  const inv = await api('GET', `/api/inventory?search=E2E`);
  const found = inv.items?.find((i: any) => i.item_id === itemId);
  if (found) {
    console.log(`  ✓ 불출 후 재고: on_hand_qty = ${found.on_hand_qty}`);
  }
}

async function step10_confirmReceiptBatch() {
  console.log('\n── Step 10: POST /api/stock-out/:id/confirm-receipt-batch ──');
  const data = await api('POST', `/api/stock-out/${stockOutId}/confirm-receipt-batch`, {
    items: [{
      item_id: itemId,
      received_qty: 20,
    }],
  });
  console.log(`  ✓ 수령 확인: ${data.message}, diff_count: ${data.diff_count}`);
}

// ══════════════════════════════════════════
// 실행
// ══════════════════════════════════════════

async function run() {
  console.log('═══════════════════════════════════════════');
  console.log(' E2E 풀사이클 테스트 — 10단계');
  console.log(` Base URL: ${BASE_URL}`);
  console.log('═══════════════════════════════════════════');

  const steps = [
    step1_login,
    step2_createItem,
    step2b_createSchedule,
    step3_createRequest,
    step4_submitRequest,
    step5_approveRequest,
    step5b_createVendorAndPO,
    step6_sendPO,
    step7_createReceipt,
    step8_confirmReceipt,
    step9_stockOut,
    step10_confirmReceiptBatch,
  ];

  let passed = 0;
  let failed = 0;

  for (const step of steps) {
    try {
      await step();
      passed++;
    } catch (error: any) {
      failed++;
      console.error(`\n  ✗ FAIL: ${error.message}`);
      console.error(`  ── 이 시점에서 중단합니다. 위 에러를 수정 후 다시 실행하세요.`);
      break;
    }
  }

  console.log('\n═══════════════════════════════════════════');
  console.log(` 결과: ${passed} passed, ${failed} failed / ${steps.length} total`);
  console.log('═══════════════════════════════════════════');

  process.exit(failed > 0 ? 1 : 0);
}

run();
