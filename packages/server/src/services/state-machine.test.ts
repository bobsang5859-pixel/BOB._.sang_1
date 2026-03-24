import {
  canTransitionRequest,
  canTransitionPO,
  canTransitionReceipt,
  canTransitionStockOut,
} from './state-machine';

// Re-declare enum values locally so tests don't depend on generated Prisma client at import time.
const RequestStatus = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  APPROVED: 'APPROVED',
  PARTIAL_APPROVED: 'PARTIAL_APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;

const POStatus = {
  DRAFT: 'DRAFT',
  SENT: 'SENT',
  PARTIAL_RECEIVED: 'PARTIAL_RECEIVED',
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
} as const;

const ReceiptStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  DIFF_CONFIRMED: 'DIFF_CONFIRMED',
  REVERSED: 'REVERSED',
  POSTED: 'POSTED',
} as const;

const StockOutStatus = {
  RECEIPT_PENDING: 'RECEIPT_PENDING',
  RECEIPT_CONFIRMED: 'RECEIPT_CONFIRMED',
  RECEIPT_DIFF: 'RECEIPT_DIFF',
  REVERSED: 'REVERSED',
  POSTED: 'POSTED',
} as const;

// ─── Request ─────────────────────────────────────────────────────────
describe('canTransitionRequest', () => {
  const validTransitions: [string, string][] = [
    ['DRAFT', 'SUBMITTED'],
    ['DRAFT', 'CANCELLED'],
    ['SUBMITTED', 'APPROVED'],
    ['SUBMITTED', 'PARTIAL_APPROVED'],
    ['SUBMITTED', 'REJECTED'],
  ];

  it.each(validTransitions)(
    'allows %s → %s',
    (from, to) => {
      expect(canTransitionRequest(from as any, to as any)).toBe(true);
    },
  );

  const invalidTransitions: [string, string][] = [
    ['APPROVED', 'DRAFT'],
    ['APPROVED', 'SUBMITTED'],
    ['REJECTED', 'DRAFT'],
    ['CANCELLED', 'DRAFT'],
    ['PARTIAL_APPROVED', 'SUBMITTED'],
    ['DRAFT', 'APPROVED'],
    ['SUBMITTED', 'CANCELLED'],
    ['DRAFT', 'DRAFT'],
  ];

  it.each(invalidTransitions)(
    'rejects %s → %s',
    (from, to) => {
      expect(canTransitionRequest(from as any, to as any)).toBe(false);
    },
  );

  describe('terminal states have no outgoing transitions', () => {
    const terminalStates = ['APPROVED', 'PARTIAL_APPROVED', 'REJECTED', 'CANCELLED'] as const;
    const allStatuses = Object.values(RequestStatus);

    it.each([...terminalStates])('%s has no valid transitions', (terminal) => {
      for (const target of allStatuses) {
        expect(canTransitionRequest(terminal as any, target as any)).toBe(false);
      }
    });
  });

  it('covers the complete matrix (non-terminal → all)', () => {
    const allStatuses = Object.values(RequestStatus);
    for (const from of allStatuses) {
      for (const to of allStatuses) {
        const result = canTransitionRequest(from as any, to as any);
        expect(typeof result).toBe('boolean');
      }
    }
  });
});

// ─── PO ──────────────────────────────────────────────────────────────
describe('canTransitionPO', () => {
  const validTransitions: [string, string][] = [
    ['DRAFT', 'SENT'],
    ['DRAFT', 'CANCELLED'],
    ['SENT', 'PARTIAL_RECEIVED'],
    ['SENT', 'CLOSED'],
    ['PARTIAL_RECEIVED', 'CLOSED'],
  ];

  it.each(validTransitions)(
    'allows %s → %s',
    (from, to) => {
      expect(canTransitionPO(from as any, to as any)).toBe(true);
    },
  );

  const invalidTransitions: [string, string][] = [
    ['CLOSED', 'DRAFT'],
    ['CANCELLED', 'DRAFT'],
    ['PARTIAL_RECEIVED', 'SENT'],
    ['CLOSED', 'SENT'],
    ['DRAFT', 'CLOSED'],
    ['DRAFT', 'PARTIAL_RECEIVED'],
    ['SENT', 'DRAFT'],
  ];

  it.each(invalidTransitions)(
    'rejects %s → %s',
    (from, to) => {
      expect(canTransitionPO(from as any, to as any)).toBe(false);
    },
  );

  describe('terminal states have no outgoing transitions', () => {
    const terminalStates = ['CLOSED', 'CANCELLED'] as const;
    const allStatuses = Object.values(POStatus);

    it.each([...terminalStates])('%s has no valid transitions', (terminal) => {
      for (const target of allStatuses) {
        expect(canTransitionPO(terminal as any, target as any)).toBe(false);
      }
    });
  });

  it('covers the complete matrix', () => {
    const allStatuses = Object.values(POStatus);
    for (const from of allStatuses) {
      for (const to of allStatuses) {
        const result = canTransitionPO(from as any, to as any);
        expect(typeof result).toBe('boolean');
      }
    }
  });
});

// ─── Receipt ─────────────────────────────────────────────────────────
describe('canTransitionReceipt', () => {
  const validTransitions: [string, string][] = [
    ['PENDING', 'CONFIRMED'],
    ['PENDING', 'DIFF_CONFIRMED'],
    ['PENDING', 'REVERSED'],
    ['CONFIRMED', 'POSTED'],
    ['DIFF_CONFIRMED', 'POSTED'],
  ];

  it.each(validTransitions)(
    'allows %s → %s',
    (from, to) => {
      expect(canTransitionReceipt(from as any, to as any)).toBe(true);
    },
  );

  const invalidTransitions: [string, string][] = [
    ['POSTED', 'PENDING'],
    ['REVERSED', 'PENDING'],
    ['CONFIRMED', 'PENDING'],
    ['POSTED', 'CONFIRMED'],
    ['REVERSED', 'CONFIRMED'],
    ['PENDING', 'POSTED'],
    ['CONFIRMED', 'REVERSED'],
  ];

  it.each(invalidTransitions)(
    'rejects %s → %s',
    (from, to) => {
      expect(canTransitionReceipt(from as any, to as any)).toBe(false);
    },
  );

  describe('terminal states have no outgoing transitions', () => {
    const terminalStates = ['REVERSED', 'POSTED'] as const;
    const allStatuses = Object.values(ReceiptStatus);

    it.each([...terminalStates])('%s has no valid transitions', (terminal) => {
      for (const target of allStatuses) {
        expect(canTransitionReceipt(terminal as any, target as any)).toBe(false);
      }
    });
  });

  it('covers the complete matrix', () => {
    const allStatuses = Object.values(ReceiptStatus);
    for (const from of allStatuses) {
      for (const to of allStatuses) {
        const result = canTransitionReceipt(from as any, to as any);
        expect(typeof result).toBe('boolean');
      }
    }
  });
});

// ─── StockOut ────────────────────────────────────────────────────────
describe('canTransitionStockOut', () => {
  const validTransitions: [string, string][] = [
    ['RECEIPT_PENDING', 'RECEIPT_CONFIRMED'],
    ['RECEIPT_PENDING', 'RECEIPT_DIFF'],
    ['RECEIPT_PENDING', 'REVERSED'],
    ['RECEIPT_CONFIRMED', 'POSTED'],
    ['RECEIPT_DIFF', 'POSTED'],
  ];

  it.each(validTransitions)(
    'allows %s → %s',
    (from, to) => {
      expect(canTransitionStockOut(from as any, to as any)).toBe(true);
    },
  );

  const invalidTransitions: [string, string][] = [
    ['POSTED', 'RECEIPT_PENDING'],
    ['REVERSED', 'RECEIPT_PENDING'],
    ['RECEIPT_CONFIRMED', 'RECEIPT_PENDING'],
    ['POSTED', 'RECEIPT_CONFIRMED'],
    ['REVERSED', 'RECEIPT_CONFIRMED'],
    ['RECEIPT_PENDING', 'POSTED'],
    ['RECEIPT_CONFIRMED', 'REVERSED'],
  ];

  it.each(invalidTransitions)(
    'rejects %s → %s',
    (from, to) => {
      expect(canTransitionStockOut(from as any, to as any)).toBe(false);
    },
  );

  describe('terminal states have no outgoing transitions', () => {
    const terminalStates = ['REVERSED', 'POSTED'] as const;
    const allStatuses = Object.values(StockOutStatus);

    it.each([...terminalStates])('%s has no valid transitions', (terminal) => {
      for (const target of allStatuses) {
        expect(canTransitionStockOut(terminal as any, target as any)).toBe(false);
      }
    });
  });

  it('covers the complete matrix', () => {
    const allStatuses = Object.values(StockOutStatus);
    for (const from of allStatuses) {
      for (const to of allStatuses) {
        const result = canTransitionStockOut(from as any, to as any);
        expect(typeof result).toBe('boolean');
      }
    }
  });
});
