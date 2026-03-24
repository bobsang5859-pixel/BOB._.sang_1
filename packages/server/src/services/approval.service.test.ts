jest.mock('../index', () => ({
  prisma: {
    wardRequest: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
    approvalAction: { create: jest.fn() },
    wardRequestItem: { findMany: jest.fn() },
    item: { findMany: jest.fn() },
    vendor: { findUnique: jest.fn() },
    purchaseOrder: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

jest.mock('./serial.service', () => ({
  generateDocNo: jest.fn().mockResolvedValue('PO-20260323-0001'),
}));

jest.mock('./state-machine', () => ({
  canTransitionRequest: jest.fn(),
}));

jest.mock('../utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

import { prisma } from '../index';
import { processApproval } from './approval.service';
import { canTransitionRequest } from './state-machine';

const mockFindUniqueOrThrow = prisma.wardRequest.findUniqueOrThrow as jest.Mock;
const mockWardRequestUpdate = prisma.wardRequest.update as jest.Mock;
const mockApprovalCreate = prisma.approvalAction.create as jest.Mock;
const mockWardRequestItemFindMany = prisma.wardRequestItem.findMany as jest.Mock;
const mockItemFindMany = prisma.item.findMany as jest.Mock;
const mockPurchaseOrderCreate = prisma.purchaseOrder.create as jest.Mock;
const mockTransaction = prisma.$transaction as jest.Mock;
const mockCanTransition = canTransitionRequest as jest.Mock;

// Helper: make $transaction execute the callback with the same prisma mock
function setupTransaction() {
  mockTransaction.mockImplementation((cb: (tx: any) => Promise<any>) => cb(prisma));
}

function makeRequest(overrides: Record<string, any> = {}) {
  return {
    id: 'req-1',
    status: 'SUBMITTED',
    request_type: 'CONSUMABLE_REGULAR',
    items: [
      { id: 'ri-1', item_id: 'item-1', requested_qty: 10 },
      { id: 'ri-2', item_id: 'item-2', requested_qty: 5 },
    ],
    ...overrides,
  };
}

describe('approval.service — processApproval', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupTransaction();
    mockCanTransition.mockReturnValue(true);
  });

  // ─── APPROVE regular request ────────────────────────────────

  describe('APPROVE regular request', () => {
    it('sets status to APPROVED and triggers auto-PO creation', async () => {
      const request = makeRequest();
      mockFindUniqueOrThrow.mockResolvedValue(request);

      const createdApproval = {
        id: 'appr-1',
        ward_request_id: 'req-1',
        approver_id: 'user-1',
        action: 'APPROVE',
        items: [],
      };
      mockApprovalCreate.mockResolvedValue(createdApproval);

      // Auto-PO mocks
      mockWardRequestItemFindMany.mockResolvedValue([
        { item_id: 'item-1', requested_qty: 10, ward_request: request },
        { item_id: 'item-2', requested_qty: 5, ward_request: request },
      ]);
      mockItemFindMany.mockResolvedValue([
        {
          id: 'item-1',
          default_vendor_id: 'vendor-1',
          price_history: [{ price: 1000, effective_from: new Date() }],
        },
        {
          id: 'item-2',
          default_vendor_id: 'vendor-1',
          price_history: [{ price: 2000, effective_from: new Date() }],
        },
      ]);
      mockPurchaseOrderCreate.mockResolvedValue({ id: 'po-1' });

      const result = await processApproval({
        wardRequestId: 'req-1',
        approverId: 'user-1',
        action: 'APPROVE' as any,
      });

      expect(result).toEqual(createdApproval);

      // Status updated to APPROVED
      expect(mockWardRequestUpdate).toHaveBeenCalledWith({
        where: { id: 'req-1' },
        data: { status: 'APPROVED' },
      });

      // Auto-PO created
      expect(mockPurchaseOrderCreate).toHaveBeenCalledTimes(1);
    });
  });

  // ─── ADJUST request ─────────────────────────────────────────

  describe('ADJUST request', () => {
    it('sets status to PARTIAL_APPROVED with adjusted quantities', async () => {
      mockFindUniqueOrThrow.mockResolvedValue(makeRequest());

      const adjustedItems = [
        { item_id: 'item-1', requested_qty: 10, approved_qty: 7 },
        { item_id: 'item-2', requested_qty: 5, approved_qty: 3 },
      ];

      const createdApproval = {
        id: 'appr-2',
        action: 'ADJUST',
        items: adjustedItems,
      };
      mockApprovalCreate.mockResolvedValue(createdApproval);

      // ADJUST doesn't auto-create PO (action !== 'APPROVE')
      const result = await processApproval({
        wardRequestId: 'req-1',
        approverId: 'user-1',
        action: 'ADJUST' as any,
        items: adjustedItems,
      });

      expect(result.items).toHaveLength(2);
      expect(result.items[0].approved_qty).toBe(7);
      expect(result.items[1].approved_qty).toBe(3);

      expect(mockWardRequestUpdate).toHaveBeenCalledWith({
        where: { id: 'req-1' },
        data: { status: 'PARTIAL_APPROVED' },
      });

      // Approval action created with items
      expect(mockApprovalCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'ADJUST',
            items: {
              create: expect.arrayContaining([
                expect.objectContaining({ item_id: 'item-1', approved_qty: 7 }),
              ]),
            },
          }),
        }),
      );
    });
  });

  // ─── REJECT request ─────────────────────────────────────────

  describe('REJECT request', () => {
    it('sets status to REJECTED and stores reason', async () => {
      mockFindUniqueOrThrow.mockResolvedValue(makeRequest());

      const createdApproval = {
        id: 'appr-3',
        action: 'REJECT',
        reason: '예산 초과',
        items: [],
      };
      mockApprovalCreate.mockResolvedValue(createdApproval);

      await processApproval({
        wardRequestId: 'req-1',
        approverId: 'user-1',
        action: 'REJECT' as any,
        reason: '예산 초과',
      });

      expect(mockApprovalCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'REJECT',
            reason: '예산 초과',
          }),
        }),
      );

      expect(mockWardRequestUpdate).toHaveBeenCalledWith({
        where: { id: 'req-1' },
        data: { status: 'REJECTED' },
      });
    });
  });

  // ─── Non-SUBMITTED request fails ────────────────────────────

  describe('non-SUBMITTED request', () => {
    it('throws when status is DRAFT', async () => {
      mockFindUniqueOrThrow.mockResolvedValue(makeRequest({ status: 'DRAFT' }));

      await expect(
        processApproval({
          wardRequestId: 'req-1',
          approverId: 'user-1',
          action: 'APPROVE' as any,
        }),
      ).rejects.toThrow('제출된 신청서만 승인할 수 있습니다.');
    });
  });

  // ─── Invalid transition fails ──────────────────────────────

  describe('invalid transition', () => {
    it('throws when status is already APPROVED', async () => {
      mockFindUniqueOrThrow.mockResolvedValue(makeRequest({ status: 'APPROVED' }));

      await expect(
        processApproval({
          wardRequestId: 'req-1',
          approverId: 'user-1',
          action: 'APPROVE' as any,
        }),
      ).rejects.toThrow('제출된 신청서만 승인할 수 있습니다.');
    });
  });

  // ─── ADHOC request — no auto-PO ─────────────────────────────

  describe('ADHOC request', () => {
    it('APPROVE does NOT auto-create PO for adhoc type', async () => {
      const request = makeRequest({ request_type: 'ADHOC' });
      mockFindUniqueOrThrow.mockResolvedValue(request);

      const createdApproval = { id: 'appr-4', action: 'APPROVE', items: [] };
      mockApprovalCreate.mockResolvedValue(createdApproval);

      await processApproval({
        wardRequestId: 'req-1',
        approverId: 'user-1',
        action: 'APPROVE' as any,
      });

      // Status changed to APPROVED
      expect(mockWardRequestUpdate).toHaveBeenCalledWith({
        where: { id: 'req-1' },
        data: { status: 'APPROVED' },
      });

      // No PO-related calls
      expect(mockWardRequestItemFindMany).not.toHaveBeenCalled();
      expect(mockItemFindMany).not.toHaveBeenCalled();
      expect(mockPurchaseOrderCreate).not.toHaveBeenCalled();
    });
  });
});
