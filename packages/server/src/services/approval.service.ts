import { prisma } from '../index';
import { ApprovalDecision, RequestStatus } from '@prisma/client';
import { generateDocNo } from './serial.service';
import { canTransitionRequest } from './state-machine';
import { logger } from '../utils/logger';

interface ApprovalInput {
  wardRequestId: string;
  approverId: string;
  action: ApprovalDecision;
  reason?: string;
  adhocAction?: 'DIRECT_ISSUE' | 'CREATE_PO';
  items?: {
    item_id?: string;
    custom_name?: string;
    requested_qty?: number;
    approved_qty?: number;
  }[];
}

export async function processApproval(input: ApprovalInput) {
  const { wardRequestId, approverId, action, reason, adhocAction, items } = input;

  const request = await prisma.wardRequest.findUniqueOrThrow({
    where: { id: wardRequestId },
    include: { items: true },
  });

  if (request.status !== 'SUBMITTED') {
    throw new Error('제출된 신청서만 승인할 수 있습니다.');
  }

  let newStatus: RequestStatus;
  switch (action) {
    case 'APPROVE':
      newStatus = 'APPROVED';
      break;
    case 'ADJUST':
      newStatus = 'PARTIAL_APPROVED';
      break;
    case 'REJECT':
      newStatus = 'REJECTED';
      break;
  }

  if (!canTransitionRequest(request.status, newStatus)) {
    throw new Error(`상태 전이 불가: ${request.status} → ${newStatus}`);
  }

  return await prisma.$transaction(async (tx) => {
    // Create approval action
    const approvalAction = await tx.approvalAction.create({
      data: {
        ward_request_id: wardRequestId,
        approver_id: approverId,
        action,
        reason,
        items: items
          ? {
              create: items.map((item) => ({
                item_id: item.item_id,
                custom_name: item.custom_name,
                requested_qty: item.requested_qty,
                approved_qty: item.approved_qty,
              })),
            }
          : undefined,
      },
      include: { items: true },
    });

    // Update request status
    await tx.wardRequest.update({
      where: { id: wardRequestId },
      data: { status: newStatus },
    });

    // Post-approval action based on request type
    if (action === 'APPROVE' || action === 'ADJUST') {
      if (
        ['CONSUMABLE_REGULAR', 'CONSUMABLE_MEDICAL', 'DIAPER', 'NIGHT_SNACK'].includes(
          request.request_type,
        )
      ) {
        // 정기 유형 → 자동 PO 생성
        await createAutoPoFromRequest(tx, request, approvalAction);
      } else if (request.request_type === 'ADHOC') {
        if (adhocAction === 'DIRECT_ISSUE') {
          // ADHOC 직접불출 → StockOut 자동 생성
          await createDirectStockOut(tx, request, approvalAction);
        } else if (adhocAction === 'CREATE_PO') {
          // ADHOC 수동발주 → PO 생성
          await createAutoPoFromRequest(tx, request, approvalAction);
        }
        // adhocAction 미지정 시 아무것도 안 함 (수동 처리)
      }
      // EQUIPMENT는 별도 처리 없음 (수동)
    }

    return approvalAction;
  });
}

async function createAutoPoFromRequest(tx: any, request: any, approval: any) {
  try {
    // Group items by default vendor
    const requestItems = await tx.wardRequestItem.findMany({
      where: { ward_request_id: request.id, item_id: { not: null } },
      include: { ward_request: true },
    });

    // Get items with vendor info
    const itemIds = requestItems.map((ri: any) => ri.item_id).filter(Boolean);
    const items = await tx.item.findMany({
      where: { id: { in: itemIds } },
      include: { price_history: { orderBy: { effective_from: 'desc' }, take: 1 } },
    });

    const vendorGroups: Record<string, any[]> = {};
    for (const ri of requestItems) {
      const item = items.find((i: any) => i.id === ri.item_id);
      if (!item?.default_vendor_id) continue;
      if (!vendorGroups[item.default_vendor_id]) {
        vendorGroups[item.default_vendor_id] = [];
      }

      // Use approved qty if available from approval items
      const approvalItem = approval.items?.find(
        (ai: any) => ai.item_id === ri.item_id,
      );
      const qty = approvalItem?.approved_qty ?? ri.requested_qty;
      const price = item.price_history[0]?.price ?? 0;

      vendorGroups[item.default_vendor_id].push({
        item_id: item.id,
        ordered_qty: qty,
        unit_price: price,
        line_amount: qty * Number(price),
      });
    }

    for (const [vendorId, poItems] of Object.entries(vendorGroups)) {
      const poNo = await generateDocNo('PO');
      const totalAmount = poItems.reduce((sum, item) => sum + item.line_amount, 0);

      await tx.purchaseOrder.create({
        data: {
          po_no: poNo,
          vendor_id: vendorId,
          created_by: approval.approver_id,
          total_amount: totalAmount,
          items: { create: poItems },
          sources: { create: { ward_request_id: request.id } },
        },
      });
    }
  } catch (e: any) {
    logger.error('Auto PO creation failed', { error: e.message, requestId: request.id });
  }
}

async function createDirectStockOut(tx: any, request: any, approval: any) {
  try {
    const { allocateFIFO, commitFIFOAllocations, updateInventoryOnStockOut } = require('./fifo.service');

    const soNo = await generateDocNo('SO');

    const so = await tx.stockOut.create({
      data: {
        so_no: soNo,
        department_id: request.department_id,
        ward_request_id: request.id,
        issued_by: approval.approver_id,
        issued_at: new Date(),
        note: '승인 시 직접불출',
      },
    });

    const requestItems = await tx.wardRequestItem.findMany({
      where: { ward_request_id: request.id, item_id: { not: null } },
    });

    // 기본 재고위치: 부서에 매핑된 위치 또는 WH-MAIN
    const deptLocation = await tx.inventoryLocation.findFirst({
      where: { department_id: request.department_id },
    });
    const locationId = deptLocation?.code || 'WH-MAIN';

    for (const ri of requestItems) {
      const approvalItem = approval.items?.find(
        (ai: any) => ai.item_id === ri.item_id,
      );
      const qty = approvalItem?.approved_qty ?? ri.requested_qty;

      try {
        const allocations = await allocateFIFO(ri.item_id, locationId, qty, tx);

        const soItem = await tx.stockOutItem.create({
          data: {
            stock_out_id: so.id,
            item_id: ri.item_id,
            issued_qty: qty,
            location_id: locationId,
          },
        });

        await commitFIFOAllocations(so.id, soItem.id, allocations, tx);
        await updateInventoryOnStockOut(ri.item_id, locationId, qty, tx);
      } catch (e: any) {
        logger.warn('Direct issue FIFO allocation failed for item', {
          itemId: ri.item_id,
          error: e.message,
        });
      }
    }
  } catch (e: any) {
    logger.error('Direct stock out creation failed', { error: e.message, requestId: request.id });
  }
}
