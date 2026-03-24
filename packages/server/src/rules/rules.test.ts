import { Decimal } from '@prisma/client/runtime/library';

// Mock logger to suppress output
jest.mock('../utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

// Mock formatters — keep addDays real
jest.mock('../utils/formatters', () => {
  const actual = jest.requireActual('../utils/formatters');
  return actual;
});

// Build mock prisma
const mockQueryRaw = jest.fn();
const mockDepletionAlertUpdateMany = jest.fn();
const mockDepletionAlertCreate = jest.fn();
const mockDepletionAlertFindMany = jest.fn();
const mockReorderRecommendationFindFirst = jest.fn();
const mockReorderRecommendationCreate = jest.fn();
const mockUsageAnomalyCreate = jest.fn();
const mockVendorFindUnique = jest.fn();
const mockDepartmentFindUnique = jest.fn();
const mockItemFindUnique = jest.fn();

jest.mock('../index', () => ({
  prisma: {
    $queryRaw: mockQueryRaw,
    depletionAlert: {
      findMany: mockDepletionAlertFindMany,
      updateMany: mockDepletionAlertUpdateMany,
      create: mockDepletionAlertCreate,
    },
    reorderRecommendation: {
      findFirst: mockReorderRecommendationFindFirst,
      create: mockReorderRecommendationCreate,
    },
    usageAnomaly: {
      create: mockUsageAnomalyCreate,
    },
    vendor: {
      findUnique: mockVendorFindUnique,
    },
    department: {
      findUnique: mockDepartmentFindUnique,
    },
    item: {
      findUnique: mockItemFindUnique,
    },
  },
}));

import { runDepletionRule } from './depletion.rule';
import { runReorderRule } from './reorder.rule';
import { runAnomalyRule } from './anomaly.rule';

beforeEach(() => {
  jest.clearAllMocks();
});

// ─── Depletion Rule ───────────────────────────────────────────────

describe('runDepletionRule', () => {
  it('should create depletion alerts for items with daily_avg > 0', async () => {
    mockQueryRaw.mockResolvedValue([
      { item_id: 'item-1', location_id: 'loc-1', on_hand_qty: 100, daily_avg: 10 },
      { item_id: 'item-2', location_id: 'loc-2', on_hand_qty: 50, daily_avg: 5 },
    ]);
    mockDepletionAlertUpdateMany.mockResolvedValue({ count: 0 });
    mockDepletionAlertCreate.mockResolvedValue({});

    await runDepletionRule();

    // Two items → deactivate old + create new for each
    expect(mockDepletionAlertUpdateMany).toHaveBeenCalledTimes(2);
    expect(mockDepletionAlertCreate).toHaveBeenCalledTimes(2);

    // Check days_remaining: 100/10 = 10, 50/5 = 10
    expect(mockDepletionAlertCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          item_id: 'item-1',
          days_remaining: 10,
          current_qty: 100,
          daily_usage_avg: 10,
          source: 'RULE',
        }),
      }),
    );
    expect(mockDepletionAlertCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          item_id: 'item-2',
          days_remaining: 10,
        }),
      }),
    );
  });

  it('should skip items with daily_avg = 0', async () => {
    mockQueryRaw.mockResolvedValue([
      { item_id: 'item-1', location_id: 'loc-1', on_hand_qty: 100, daily_avg: 0 },
    ]);

    await runDepletionRule();

    expect(mockDepletionAlertCreate).not.toHaveBeenCalled();
    expect(mockDepletionAlertUpdateMany).not.toHaveBeenCalled();
  });

  it('should deactivate old active alerts before creating new ones', async () => {
    mockQueryRaw.mockResolvedValue([
      { item_id: 'item-1', location_id: 'loc-1', on_hand_qty: 60, daily_avg: 3 },
    ]);
    mockDepletionAlertUpdateMany.mockResolvedValue({ count: 1 });
    mockDepletionAlertCreate.mockResolvedValue({});

    await runDepletionRule();

    // updateMany should be called before create
    expect(mockDepletionAlertUpdateMany).toHaveBeenCalledWith({
      where: { item_id: 'item-1', is_active: true },
      data: { is_active: false },
    });
    expect(mockDepletionAlertCreate).toHaveBeenCalledTimes(1);

    // Verify order: updateMany called first
    const updateOrder = mockDepletionAlertUpdateMany.mock.invocationCallOrder[0];
    const createOrder = mockDepletionAlertCreate.mock.invocationCallOrder[0];
    expect(updateOrder).toBeLessThan(createOrder);
  });
});

// ─── Reorder Rule ─────────────────────────────────────────────────

describe('runReorderRule', () => {
  function makeAlert(overrides: Record<string, any> = {}) {
    return {
      item_id: 'item-1',
      days_remaining: 5,
      current_qty: 50,
      daily_usage_avg: new Decimal(10),
      item: {
        id: 'item-1',
        reorder_days_threshold: 14,
        min_order_qty: 10,
        default_vendor_id: 'vendor-1',
        price_history: [{ price: new Decimal(5000) }],
      },
      ...overrides,
    };
  }

  it('should create recommendation when item is within reorder threshold', async () => {
    // days_remaining (5) <= reorder_days_threshold (14) → should create
    mockDepletionAlertFindMany.mockResolvedValue([makeAlert()]);
    mockReorderRecommendationFindFirst.mockResolvedValue(null);
    mockVendorFindUnique.mockResolvedValue({ id: 'vendor-1', lead_time_days: 3 });
    mockQueryRaw.mockResolvedValue([{ std_dev: 2 }]); // calculateUsageStdDev
    mockReorderRecommendationCreate.mockResolvedValue({});

    await runReorderRule();

    expect(mockReorderRecommendationCreate).toHaveBeenCalledTimes(1);
    expect(mockReorderRecommendationCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          item_id: 'item-1',
          urgency: 'HIGH', // days_remaining=5, 3 < 5 <= 7 → HIGH
          source: 'RULE',
        }),
      }),
    );
  });

  it('should not create recommendation when item is outside threshold', async () => {
    // days_remaining (20) > reorder_days_threshold (14)
    mockDepletionAlertFindMany.mockResolvedValue([makeAlert({ days_remaining: 20 })]);

    await runReorderRule();

    expect(mockReorderRecommendationCreate).not.toHaveBeenCalled();
  });

  it('should skip when an existing PENDING recommendation exists', async () => {
    mockDepletionAlertFindMany.mockResolvedValue([makeAlert()]);
    mockReorderRecommendationFindFirst.mockResolvedValue({ id: 'existing-rec' });

    await runReorderRule();

    expect(mockReorderRecommendationCreate).not.toHaveBeenCalled();
  });

  it.each([
    { days_remaining: 2, expected: 'CRITICAL' },
    { days_remaining: 5, expected: 'HIGH' },
    { days_remaining: 10, expected: 'NORMAL' },
  ])('should assign urgency $expected when days_remaining=$days_remaining', async ({ days_remaining, expected }) => {
    mockDepletionAlertFindMany.mockResolvedValue([makeAlert({ days_remaining })]);
    mockReorderRecommendationFindFirst.mockResolvedValue(null);
    mockVendorFindUnique.mockResolvedValue({ id: 'vendor-1', lead_time_days: 3 });
    mockQueryRaw.mockResolvedValue([{ std_dev: 2 }]);
    mockReorderRecommendationCreate.mockResolvedValue({});

    await runReorderRule();

    expect(mockReorderRecommendationCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ urgency: expected }),
      }),
    );
  });
});

// ─── Anomaly Rule ─────────────────────────────────────────────────

describe('runAnomalyRule', () => {
  it('should create SPIKE anomaly when usage is 200%+ above average', async () => {
    // deviation_pct = ((300 - 100) / 100) * 100 = 200
    mockQueryRaw.mockResolvedValue([
      {
        department_id: 'dept-1',
        item_id: 'item-1',
        expected: 100,
        actual: 300,
        deviation_pct: 200,
      },
    ]);
    mockDepartmentFindUnique.mockResolvedValue({ id: 'dept-1', name: '내과' });
    mockItemFindUnique.mockResolvedValue({ id: 'item-1', name: '주사기' });
    mockUsageAnomalyCreate.mockResolvedValue({});

    await runAnomalyRule();

    expect(mockUsageAnomalyCreate).toHaveBeenCalledTimes(1);
    expect(mockUsageAnomalyCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          item_id: 'item-1',
          department_id: 'dept-1',
          anomaly_type: 'SPIKE',
          expected_usage: 100,
          actual_usage: 300,
          severity: 'MEDIUM', // |200| > 150 → MEDIUM
          source: 'RULE',
        }),
      }),
    );
  });

  it('should create DROP anomaly when usage is below 30% of average', async () => {
    // deviation_pct = ((2 - 10) / 10) * 100 = -80
    mockQueryRaw.mockResolvedValue([
      {
        department_id: 'dept-2',
        item_id: 'item-2',
        expected: 10,
        actual: 2,
        deviation_pct: -80,
      },
    ]);
    mockDepartmentFindUnique.mockResolvedValue({ id: 'dept-2', name: '외과' });
    mockItemFindUnique.mockResolvedValue({ id: 'item-2', name: '거즈' });
    mockUsageAnomalyCreate.mockResolvedValue({});

    await runAnomalyRule();

    expect(mockUsageAnomalyCreate).toHaveBeenCalledTimes(1);
    expect(mockUsageAnomalyCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          anomaly_type: 'DROP',
          severity: 'LOW', // |80| < 150 → LOW
        }),
      }),
    );
  });

  it('should not create anomaly for normal usage', async () => {
    // The SQL query itself filters anomalies, so an empty result means normal usage
    mockQueryRaw.mockResolvedValue([]);

    await runAnomalyRule();

    expect(mockUsageAnomalyCreate).not.toHaveBeenCalled();
  });
});
