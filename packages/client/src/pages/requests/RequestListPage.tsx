import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWardRequests } from '../../hooks/useRequests';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import type { WardRequest, RequestStatus } from '../../types';

const statusTabs: { label: string; value: RequestStatus | '' }[] = [
  { label: '전체', value: '' },
  { label: '초안', value: 'DRAFT' },
  { label: '제출', value: 'SUBMITTED' },
  { label: '승인', value: 'APPROVED' },
  { label: '반려', value: 'REJECTED' },
];

const requestTypeLabels: Record<string, string> = {
  CONSUMABLE_REGULAR: '일반소모품',
  CONSUMABLE_MEDICAL: '의료소모품',
  DIAPER: '기저귀',
  NIGHT_SNACK: '야식',
  ADHOC: '수시',
  EQUIPMENT: '비품',
};

export default function RequestListPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<RequestStatus | ''>('');
  const limit = 20;

  const { data, isLoading, error } = useWardRequests({
    page,
    limit,
    status: statusFilter || undefined,
  });

  const columns = [
    { key: 'request_no', label: '신청번호', sortable: true },
    {
      key: 'department',
      label: '부서',
      render: (r: WardRequest) => r.department?.name || r.department_id,
    },
    {
      key: 'requester',
      label: '신청자',
      render: (r: WardRequest) => r.requester?.display_name || r.requester_id,
    },
    {
      key: 'request_type',
      label: '유형',
      render: (r: WardRequest) => requestTypeLabels[r.request_type] || r.request_type,
    },
    {
      key: 'status',
      label: '상태',
      render: (r: WardRequest) => <StatusBadge status={r.status} />,
    },
    {
      key: 'created_at',
      label: '일시',
      render: (r: WardRequest) => new Date(r.created_at).toLocaleDateString('ko-KR'),
    },
  ];

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">부서 신청 목록</h1>
          <p className="page-subtitle">소모품 신청 내역</p>
        </div>
        <button className="btn-primary" onClick={() => navigate('/requests/new')}>
          신규 신청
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

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          데이터를 불러오는 중 오류가 발생했습니다.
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
          onRowClick={(r: WardRequest) => navigate(`/requests/${r.id}`)}
          loading={isLoading}
        />
      </div>
    </div>
  );
}
