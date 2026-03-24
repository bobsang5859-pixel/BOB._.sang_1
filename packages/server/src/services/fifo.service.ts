import { PrismaClient } from '@prisma/client';
import { prisma } from '../index';
import { Decimal } from '@prisma/client/runtime/library';

// 트랜잭션 클라이언트 또는 일반 클라이언트 모두 사용 가능하도록
type PrismaLike = Pick<PrismaClient, 'inventoryLot' | 'stockOutLotAllocation' | 'inventory'>;

interface AllocationResult {
  lotId: string;
  qty: number;
  unitCost: Decimal;
  lineAmount: Decimal;
}

export type { AllocationResult };

export async function allocateFIFO(
  itemId: string,
  locationId: string,
  requestedQty: number,
  tx?: any,
): Promise<AllocationResult[]> {
  const db = tx || prisma;

  const lots = await db.inventoryLot.findMany({
    where: {
      item_id: itemId,
      location_id: locationId,
      remaining_qty: { gt: 0 },
    },
    orderBy: { received_at: 'asc' },
  });

  const allocations: AllocationResult[] = [];
  let remaining = requestedQty;

  for (const lot of lots) {
    if (remaining <= 0) break;

    const allocQty = Math.min(remaining, lot.remaining_qty);
    const lineAmount = new Decimal(allocQty).mul(lot.unit_cost);

    allocations.push({
      lotId: lot.id,
      qty: allocQty,
      unitCost: lot.unit_cost,
      lineAmount,
    });

    remaining -= allocQty;
  }

  if (remaining > 0) {
    throw new Error(
      `재고 부족: ${itemId} 요청 ${requestedQty}개 중 ${remaining}개 부족`,
    );
  }

  return allocations;
}

export async function commitFIFOAllocations(
  stockOutId: string,
  stockOutItemId: string,
  allocations: AllocationResult[],
  tx?: any,
): Promise<void> {
  const db = tx || prisma;

  for (const alloc of allocations) {
    await db.inventoryLot.update({
      where: { id: alloc.lotId },
      data: { remaining_qty: { decrement: alloc.qty } },
    });

    await db.stockOutLotAllocation.create({
      data: {
        stock_out_id: stockOutId,
        stock_out_item_id: stockOutItemId,
        inventory_lot_id: alloc.lotId,
        issued_qty: alloc.qty,
        unit_cost: alloc.unitCost,
        line_amount: alloc.lineAmount,
      },
    });
  }
}

export async function updateInventoryOnStockOut(
  itemId: string,
  locationId: string,
  qty: number,
  tx?: any,
): Promise<void> {
  const db = tx || prisma;

  await db.inventory.update({
    where: { item_id_location_id: { item_id: itemId, location_id: locationId } },
    data: { on_hand_qty: { decrement: qty } },
  });
}

export async function updateInventoryOnStockIn(
  itemId: string,
  locationId: string,
  qty: number,
  unitCost: Decimal,
  tx?: any,
): Promise<void> {
  const db = tx || prisma;

  const existing = await db.inventory.findUnique({
    where: { item_id_location_id: { item_id: itemId, location_id: locationId } },
  });

  if (existing) {
    const totalQty = existing.on_hand_qty + qty;
    const totalCost = new Decimal(existing.on_hand_qty)
      .mul(existing.avg_unit_cost)
      .add(new Decimal(qty).mul(unitCost));
    const newAvgCost = totalQty > 0 ? totalCost.div(totalQty) : new Decimal(0);

    await db.inventory.update({
      where: { item_id_location_id: { item_id: itemId, location_id: locationId } },
      data: { on_hand_qty: totalQty, avg_unit_cost: newAvgCost },
    });
  } else {
    await db.inventory.create({
      data: {
        item_id: itemId,
        location_id: locationId,
        on_hand_qty: qty,
        avg_unit_cost: unitCost,
      },
    });
  }
}
