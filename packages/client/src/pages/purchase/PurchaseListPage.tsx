import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import type { PurchaseOrder, POStatus } from '../../types';

const statusTabs: { label: string; value: POStatus | '' }[] = [
  { label: '전체', value: '' },
  { label: '초안', value: 'DRAFT' },
  { label: '발송됨', value: 'SENT' },
  { label: '부분입하', value: 'PARTIAL_RECEIVED' },
  { label: '완료', value: 'CLOSED' },
  { label: '취소', value: 'CANCELLED' },
];

export default function PurchaseListPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<POStatus | ''>('');
  const [error, setError] = useState('');
  const limit = 20;

  const { data, isLoading, error: fetchError } = useQuery({
    queryKey: ['purchase-orders', { page, limit, status: statusFilter || undefined }],
    queryFn: () =>
      apiClient.get('/api/purchase-orders', {
        params: { page, limit, status: statusFilter || undefined },
      }).then((r) => r.data),
  });

  const sendPO = useMutation({
    mutationFn: (id: string) => apiClient.post(`/api/purchase-orders/${id}/send`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setError('');
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || '발송에 실패했습니다.');
    },
  });

  const handleSend = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm('발주서를 발송하시겠습니까?')) {
      sendPO.mutate(id);
    }
  };

  const columns = [
    { key: 'po_no', label: 'PO번호', sortable: true },
    {
      key: 'vendor',
      label: '업체',
      render: (po: PurchaseOrder) => po.vendor?.name || po.vendor_id,
    },
    {
      key: 'status',
      label: '상태',
      render: (po: PurchaseOrder) => <StatusBadge status={po.status} />,
    },
    {
      key: 'total_amount',
      label: '금액',
      render: (po: PurchaseOrder) => `${Number(po.total_amount).toLocaleString()}원`,
    },
    {
      key: 'created_at',
      label: '일시',
      render: (po: PurchaseOrder) => new Date(po.created_at).toLocaleDateString('ko-KR'),
    },
    {
      key: 'actions',
      label: '',
      render: (po: PurchaseOrder) =>
        po.status === 'DRAFT' ? (
          <button
            className="btn-primary text-xs px-2 py-1"
            onClick={(e) => handleSend(e, po.id)}
            disabled={sendPO.isPending}
          >
            발송
          </button>
        ) : null,
    },
  ];

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">발주 관리</h1>
          <p className="page-subtitle">구매 발주서 목록</p>
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            apiClient.post('/api/purchase-orders').then(() => {
              queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            }).catch((err) => {
              setError(err.response?.data?.error || '발주서 생성에 실패했습니다.');
            });
          }}
        >
          발주서 생성
        </button>
      </div>

      {/* Status Tabs */}
      <div className="flex gap-1 mb-4 border-b border-gray-200">
        {statusTabs.map((tab) => (
          <button
            key={tab.value}
            onClick={() => { setStatusFilter(tab.value); setPage(1); }}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              statusFilter === tab.value
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {(fetchError || error) && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error || '데이터를 불러오는 중 오류가 발생했습니다.'}
        </div>
      )}

      <div className="card">
        <DataTable
          columns={columns}
          data={data?.items || []}
          total={data?.total || 0}
          page={page}
          limit={limit}
          onPageChange={setPage}
          loading={isLoading}
          emptyMessage="발주서가 없습니다."
        />
      </div>
    </div>
  );
}
