import React from 'react';

type BadgeType = 'request' | 'po' | 'receipt' | 'stockout';

const statusMaps: Record<BadgeType, Record<string, { label: string; className: string }>> = {
  request: {
    DRAFT: { label: '초안', className: 'badge-gray' },
    SUBMITTED: { label: '제출됨', className: 'badge-blue' },
    APPROVED: { label: '승인', className: 'badge-green' },
    PARTIAL_APPROVED: { label: '부분승인', className: 'badge-yellow' },
    REJECTED: { label: '반려', className: 'badge-red' },
    CANCELLED: { label: '취소', className: 'badge-gray' },
  },
  po: {
    DRAFT: { label: '초안', className: 'badge-gray' },
    SENT: { label: '발송됨', className: 'badge-blue' },
    PARTIAL_RECEIVED: { label: '부분입하', className: 'badge-yellow' },
    CLOSED: { label: '완료', className: 'badge-green' },
    CANCELLED: { label: '취소', className: 'badge-gray' },
  },
  receipt: {
    PENDING: { label: '대기', className: 'badge-yellow' },
    CONFIRMED: { label: '확인', className: 'badge-green' },
    DIFF_CONFIRMED: { label: '차이확인', className: 'badge-yellow' },
    REVERSED: { label: '취소', className: 'badge-red' },
    POSTED: { label: '확정', className: 'badge-green' },
  },
  stockout: {
    DRAFT: { label: '초안', className: 'badge-gray' },
    RECEIPT_PENDING: { label: '수령대기', className: 'badge-yellow' },
    RECEIPT_CONFIRMED: { label: '수령확인', className: 'badge-green' },
    RECEIPT_DIFF: { label: '수량차이', className: 'badge-red' },
    CANCELLED: { label: '취소', className: 'badge-gray' },
  },
};

// Flat fallback map used when no type is provided
const defaultMap: Record<string, { label: string; className: string }> = {
  ...statusMaps.request,
  ...statusMaps.po,
  ...statusMaps.receipt,
  ...statusMaps.stockout,
  CRITICAL: { label: '긴급', className: 'badge-red' },
  HIGH: { label: '높음', className: 'badge-yellow' },
  NORMAL: { label: '보통', className: 'badge-blue' },
  LOW: { label: '낮음', className: 'badge-gray' },
  SPIKE: { label: '급증', className: 'badge-red' },
  DROP: { label: '급감', className: 'badge-blue' },
  ACCEPTED: { label: '승인', className: 'badge-green' },
  EXPIRED: { label: '만료', className: 'badge-gray' },
};

export interface StatusBadgeProps {
  status: string;
  type?: BadgeType;
  className?: string;
}

export default function StatusBadge({ status, type, className: extraClass }: StatusBadgeProps) {
  const map = type ? statusMaps[type] : defaultMap;
  const config = map[status] ?? { label: status, className: 'badge-gray' };

  return <span className={config.className}>{config.label}</span>;
}
