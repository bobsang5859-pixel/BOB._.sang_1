import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';

export default function StockOutPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');

  // Approved requests ready for issue
  const { data: approvedRequests, isLoading: reqLoading } = useQuery({
    queryKey: ['approved-requests-for-issue'],
    queryFn: () => apiClient.get('/api/requests', { params: { status: 'APPROVED', not_issued: true } }).then((r) => r.data),
  });

  // Stock out workboard
  const { data: stockOuts, isLoading: soLoading } = useQuery({
    queryKey: ['stock-out-workboard'],
    queryFn: () => apiClient.get('/api/stock-out/workboard').then((r) => r.data),
  });

  // Pending receipt confirmations
  const { data: pendingReceipts, isLoading: prLoading } = useQuery({
    queryKey: ['stock-out-pending-receipts'],
    queryFn: () => apiClient.get('/api/stock-out', { params: { status: 'RECEIPT_PENDING' } }).then((r) => r.data),
  });

  const issueMutation = useMutation({
    mutationFn: (requestId: string) =>
      apiClient.post('/api/stock-out/issue', { request_id: requestId }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approved-requests-for-issue'] });
      queryClient.invalidateQueries({ queryKey: ['stock-out-workboard'] });
      queryClient.invalidateQueries({ queryKey: ['stock-out-pending-receipts'] });
      setError('');
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || '불출 처리에 실패했습니다.');
    },
  });

  const confirmReceiptMutation = useMutation({
    mutationFn: (soId: string) =>
      apiClient.post(`/api/stock-out/${soId}/confirm-receipt`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock-out-pending-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['stock-out-workboard'] });
      setError('');
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || '수령 확인에 실패했습니다.');
    },
  });

  const approvedColumns = [
    { key: 'request_no', label: '신청번호' },
    { key: 'department', label: '부서', render: (r: any) => r.department?.name || r.department_id },
    { key: 'requester', label: '신청자', render: (r: any) => r.requester?.display_name || '-' },
    { key: 'items_count', label: '품목수', render: (r: any) => r.items?.length || 0 },
    {
      key: 'created_at',
      label: '승인일',
      render: (r: any) => new Date(r.created_at).toLocaleDateString('ko-KR'),
    },
    {
      key: 'actions',
      label: '',
      render: (r: any) => (
        <button
          className="btn-primary text-xs px-2 py-1"
          onClick={(e) => { e.stopPropagation(); issueMutation.mutate(r.id); }}
          disabled={issueMutation.isPending}
        >
          불출
        </button>
      ),
    },
  ];

  const receiptColumns = [
    { key: 'so_no', label: '불출번호' },
    { key: 'department', label: '부서', render: (so: any) => so.department?.name || so.department_id },
    { key: 'status', label: '상태', render: (so: any) => <StatusBadge status={so.status} /> },
    { key: 'items_count', label: '품목수', render: (so: any) => so.items?.length || 0 },
    {
      key: 'created_at',
      label: '불출일',
      render: (so: any) => new Date(so.created_at).toLocaleDateString('ko-KR'),
    },
    {
      key: 'actions',
      label: '',
      render: (so: any) =>
        so.status === 'RECEIPT_PENDING' ? (
          <button
            className="btn-primary text-xs px-2 py-1"
            onClick={(e) => { e.stopPropagation(); confirmReceiptMutation.mutate(so.id); }}
            disabled={confirmReceiptMutation.isPending}
          >
            수령확인
          </button>
        ) : null,
    },
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">불출 관리</h1>
        <p className="page-subtitle">불출 작업 및 수령 확인</p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Approved Requests - Ready for Issue */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4">승인 완료 - 불출 대기</h2>
        <DataTable
          columns={approvedColumns}
          data={approvedRequests?.items || []}
          loading={reqLoading}
          emptyMessage="불출 대기 중인 신청이 없습니다."
        />
      </div>

      {/* Stock Out Workboard */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4">불출 현황</h2>
        <DataTable
          columns={[
            { key: 'so_no', label: '불출번호' },
            { key: 'department', label: '부서', render: (so: any) => so.department?.name || so.department_id },
            { key: 'status', label: '상태', render: (so: any) => <StatusBadge status={so.status} /> },
            { key: 'items_count', label: '품목수', render: (so: any) => so.items?.length || 0 },
            {
              key: 'created_at',
              label: '불출일',
              render: (so: any) => so.created_at ? new Date(so.created_at).toLocaleDateString('ko-KR') : '-',
            },
          ]}
          data={stockOuts?.items || []}
          loading={soLoading}
          emptyMessage="진행 중인 불출이 없습니다."
        />
      </div>

      {/* Pending Receipt Confirmations */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">수령 대기</h2>
        <DataTable
          columns={receiptColumns}
          data={pendingReceipts?.items || []}
          loading={prLoading}
          emptyMessage="수령 대기 중인 불출이 없습니다."
        />
      </div>
    </div>
  );
}
