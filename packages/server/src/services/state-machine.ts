import { RequestStatus, POStatus, ReceiptStatus, StockOutStatus } from '@prisma/client';

// ── Request State Transitions ──
const requestTransitions: Record<RequestStatus, RequestStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'PARTIAL_APPROVED', 'REJECTED'],
  APPROVED: [],
  PARTIAL_APPROVED: [],
  REJECTED: [],
  CANCELLED: [],
};

export function canTransitionRequest(from: RequestStatus, to: RequestStatus): boolean {
  return requestTransitions[from]?.includes(to) ?? false;
}

// ── PO State Transitions ──
const poTransitions: Record<POStatus, POStatus[]> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['PARTIAL_RECEIVED', 'CLOSED'],
  PARTIAL_RECEIVED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

export function canTransitionPO(from: POStatus, to: POStatus): boolean {
  return poTransitions[from]?.includes(to) ?? false;
}

// ── Receipt State Transitions ──
const receiptTransitions: Record<ReceiptStatus, ReceiptStatus[]> = {
  PENDING: ['CONFIRMED', 'DIFF_CONFIRMED', 'REVERSED'],
  CONFIRMED: ['POSTED'],
  DIFF_CONFIRMED: ['POSTED'],
  REVERSED: [],
  POSTED: [],
};

export function canTransitionReceipt(from: ReceiptStatus, to: ReceiptStatus): boolean {
  return receiptTransitions[from]?.includes(to) ?? false;
}

// ── StockOut State Transitions ──
const stockOutTransitions: Record<StockOutStatus, StockOutStatus[]> = {
  RECEIPT_PENDING: ['RECEIPT_CONFIRMED', 'RECEIPT_DIFF', 'REVERSED'],
  RECEIPT_CONFIRMED: ['POSTED'],
  RECEIPT_DIFF: ['POSTED'],
  REVERSED: [],
  POSTED: [],
};

export function canTransitionStockOut(from: StockOutStatus, to: StockOutStatus): boolean {
  return stockOutTransitions[from]?.includes(to) ?? false;
}
