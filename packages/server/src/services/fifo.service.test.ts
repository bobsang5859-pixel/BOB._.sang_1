import { Decimal } from '@prisma/client/runtime/library';

jest.mock('../index', () => ({
  prisma: {
    inventoryLot: { findMany: jest.fn(), update: jest.fn() },
    stockOutLotAllocation: { create: jest.fn() },
    inventory: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
  },
}));

import { prisma } from '../index';
import {
  allocateFIFO,
  commitFIFOAllocations,
  updateInventoryOnStockOut,
  updateInventoryOnStockIn,
} from './fifo.service';

const mockFindMany = prisma.inventoryLot.findMany as jest.Mock;
const mockLotUpdate = prisma.inventoryLot.update as jest.Mock;
const mockAllocationCreate = prisma.stockOutLotAllocation.create as jest.Mock;
const mockInvFindUnique = prisma.inventory.findUnique as jest.Mock;
const mockInvUpdate = prisma.inventory.update as jest.Mock;
const mockInvCreate = prisma.inventory.create as jest.Mock;

describe('fifo.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ─── allocateFIFO ───────────────────────────────────────────

  describe('allocateFIFO', () => {
    it('single lot sufficient — allocates requested qty from one lot', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'lot-1',
          remaining_qty: 100,
          unit_cost: new Decimal(500),
          received_at: new Date('2026-01-01'),
        },
      ]);

      const result = await allocateFIFO('item-1', 'loc-1', 30);

      expect(result).toHaveLength(1);
      expect(result[0].lotId).toBe('lot-1');
      expect(result[0].qty).toBe(30);
      expect(result[0].unitCost).toEqual(new Decimal(500));
      expect(result[0].lineAmount).toEqual(new Decimal(30).mul(500));
    });

    it('multiple lots FIFO order — depletes earlier lot first then takes from next', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'lot-1',
          remaining_qty: 20,
          unit_cost: new Decimal(500),
          received_at: new Date('2026-01-01'),
        },
        {
          id: 'lot-2',
          remaining_qty: 50,
          unit_cost: new Decimal(600),
          received_at: new Date('2026-01-10'),
        },
      ]);

      const result = await allocateFIFO('item-1', 'loc-1', 40);

      expect(result).toHaveLength(2);
      // First lot fully consumed
      expect(result[0]).toEqual({
        lotId: 'lot-1',
        qty: 20,
        unitCost: new Decimal(500),
        lineAmount: new Decimal(20).mul(500),
      });
      // Second lot partially consumed
      expect(result[1]).toEqual({
        lotId: 'lot-2',
        qty: 20,
        unitCost: new Decimal(600),
        lineAmount: new Decimal(20).mul(600),
      });
    });

    it('exact depletion — request exactly the remaining qty', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'lot-1',
          remaining_qty: 50,
          unit_cost: new Decimal(1000),
          received_at: new Date('2026-01-01'),
        },
      ]);

      const result = await allocateFIFO('item-1', 'loc-1', 50);

      expect(result).toHaveLength(1);
      expect(result[0].qty).toBe(50);
      expect(result[0].lotId).toBe('lot-1');
    });

    it('insufficient stock — throws error with 재고 부족', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'lot-1',
          remaining_qty: 10,
          unit_cost: new Decimal(500),
          received_at: new Date('2026-01-01'),
        },
        {
          id: 'lot-2',
          remaining_qty: 5,
          unit_cost: new Decimal(500),
          received_at: new Date('2026-01-05'),
        },
      ]);

      await expect(allocateFIFO('item-1', 'loc-1', 30)).rejects.toThrow('재고 부족');
    });

    it('empty inventory — no lots found throws error', async () => {
      mockFindMany.mockResolvedValue([]);

      await expect(allocateFIFO('item-1', 'loc-1', 1)).rejects.toThrow('재고 부족');
    });

    it('unit cost calculation — lineAmount equals qty × unitCost per allocation', async () => {
      mockFindMany.mockResolvedValue([
        {
          id: 'lot-1',
          remaining_qty: 10,
          unit_cost: new Decimal(1500),
          received_at: new Date('2026-01-01'),
        },
        {
          id: 'lot-2',
          remaining_qty: 30,
          unit_cost: new Decimal(2000),
          received_at: new Date('2026-01-10'),
        },
      ]);

      const result = await allocateFIFO('item-1', 'loc-1', 25);

      expect(result[0].lineAmount).toEqual(new Decimal(10).mul(1500)); // 15000
      expect(result[1].lineAmount).toEqual(new Decimal(15).mul(2000)); // 30000
    });
  });

  // ─── commitFIFOAllocations ──────────────────────────────────

  describe('commitFIFOAllocations', () => {
    it('decrements lot qty and creates allocation records for each allocation', async () => {
      const allocations = [
        { lotId: 'lot-1', qty: 20, unitCost: new Decimal(500), lineAmount: new Decimal(10000) },
        { lotId: 'lot-2', qty: 10, unitCost: new Decimal(600), lineAmount: new Decimal(6000) },
      ];

      await commitFIFOAllocations('so-1', 'soi-1', allocations);

      expect(mockLotUpdate).toHaveBeenCalledTimes(2);
      expect(mockLotUpdate).toHaveBeenCalledWith({
        where: { id: 'lot-1' },
        data: { remaining_qty: { decrement: 20 } },
      });
      expect(mockLotUpdate).toHaveBeenCalledWith({
        where: { id: 'lot-2' },
        data: { remaining_qty: { decrement: 10 } },
      });

      expect(mockAllocationCreate).toHaveBeenCalledTimes(2);
      expect(mockAllocationCreate).toHaveBeenCalledWith({
        data: {
          stock_out_id: 'so-1',
          stock_out_item_id: 'soi-1',
          inventory_lot_id: 'lot-1',
          issued_qty: 20,
          unit_cost: new Decimal(500),
          line_amount: new Decimal(10000),
        },
      });
    });
  });

  // ─── updateInventoryOnStockOut ──────────────────────────────

  describe('updateInventoryOnStockOut', () => {
    it('decrements on_hand_qty by the given quantity', async () => {
      await updateInventoryOnStockOut('item-1', 'loc-1', 25);

      expect(mockInvUpdate).toHaveBeenCalledWith({
        where: { item_id_location_id: { item_id: 'item-1', location_id: 'loc-1' } },
        data: { on_hand_qty: { decrement: 25 } },
      });
    });
  });

  // ─── updateInventoryOnStockIn ───────────────────────────────

  describe('updateInventoryOnStockIn', () => {
    it('weighted average — existing 100@1000 + 50@2000 → avg 1333.33', async () => {
      mockInvFindUnique.mockResolvedValue({
        on_hand_qty: 100,
        avg_unit_cost: new Decimal(1000),
      });

      await updateInventoryOnStockIn('item-1', 'loc-1', 50, new Decimal(2000));

      expect(mockInvUpdate).toHaveBeenCalledTimes(1);
      const callArgs = mockInvUpdate.mock.calls[0][0];
      expect(callArgs.data.on_hand_qty).toBe(150);

      // (100*1000 + 50*2000) / 150 = 200000/150 ≈ 1333.33...
      const avgCost = callArgs.data.avg_unit_cost as Decimal;
      expect(avgCost.toDecimalPlaces(2).toNumber()).toBeCloseTo(1333.33, 2);
    });

    it('creates new inventory record when none exists', async () => {
      mockInvFindUnique.mockResolvedValue(null);

      await updateInventoryOnStockIn('item-1', 'loc-1', 50, new Decimal(2000));

      expect(mockInvCreate).toHaveBeenCalledWith({
        data: {
          item_id: 'item-1',
          location_id: 'loc-1',
          on_hand_qty: 50,
          avg_unit_cost: new Decimal(2000),
        },
      });
      expect(mockInvUpdate).not.toHaveBeenCalled();
    });
  });
});
