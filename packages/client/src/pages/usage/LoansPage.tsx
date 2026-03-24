import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import ItemSearchCombobox from '../../components/ItemSearchCombobox';
import type { Item, Department } from '../../types';

type Tab = 'register' | 'status';
type LoanStatus = '' | 'ACTIVE' | 'RETURNED' | 'REVERSED';

interface ItemWithStock extends Item {
  stock: number;
}

export default function LoansPage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [activeTab, setActiveTab] = useState<Tab>('register');

  const tabs: { key: Tab; label: string }[] = [
    { key: 'register', label: '대여등록' },
    { key: 'status', label: '대여현황' },
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">대여 관리</h1>
        <p className="page-subtitle">부서 간 물품 대여 등록 및 현황</p>
      </div>

      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.key
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'register' && (
        <LoanRegister
          departmentId={user?.department_id}
          toast={toast}
          queryClient={queryClient}
        />
      )}
      {activeTab === 'status' && (
        <LoanStatusList toast={toast} queryClient={queryClient} />
      )}

      <ToastContainer />
    </div>
  );
}

/* ─── Tab 1: 대여등록 ─── */
function LoanRegister({
  departmentId,
  toast,
  queryClient,
}: {
  departmentId?: string;
  toast: { success: (m: string) => void; error: (m: string) => void };
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [toDeptId, setToDeptId] = useState('');
  const [selectedItem, setSelectedItem] = useState<ItemWithStock | null>(null);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () =>
      apiClient.get('/api/departments').then((r) => r.data?.items || r.data || []),
  });

  const submitMutation = useMutation({
    mutationFn: (payload: any) =>
      apiClient.post('/api/usage/loans', payload).then((r) => r.data),
    onSuccess: () => {
      toast.success('대여 등록이 완료되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['loans'] });
      setSelectedItem(null);
      setToDeptId('');
      setQty(1);
      setNote('');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '대여 등록에 실패했습니다.');
    },
  });

  const handleSubmit = () => {
    if (!toDeptId) {
      toast.error('대여 받는 부서를 선택해주세요.');
      return;
    }
    if (!selectedItem) {
      toast.error('품목을 선택해주세요.');
      return;
    }
    if (qty <= 0) {
      toast.error('수량은 1 이상이어야 합니다.');
      return;
    }

    submitMutation.mutate({
      item_id: selectedItem.id,
      from_dept_id: departmentId,
      to_dept_id: toDeptId,
      qty,
      note: note || undefined,
    });
  };

  const fromDeptName =
    departments?.find((d: Department) => d.id === departmentId)?.name || departmentId || '-';
  const sameDept = toDeptId !== '' && toDeptId === departmentId;

  return (
    <div className="card max-w-2xl">
      <h2 className="text-lg font-semibold mb-4">대여 등록</h2>

      {/* From department */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">대여 부서 (출고)</label>
        <div className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg text-sm text-gray-700">
          {fromDeptName}
        </div>
      </div>

      {/* To department */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">대여 받는 부서 (입고)</label>
        <select
          className="input w-full"
          value={toDeptId}
          onChange={(e) => setToDeptId(e.target.value)}
        >
          <option value="">부서를 선택하세요</option>
          {departments?.map((d: Department) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {/* Same department warning */}
      {sameDept && (
        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-300 rounded-lg text-sm text-yellow-800">
          같은 부서 간 대여입니다. 확인해주세요.
        </div>
      )}

      {/* Item search */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">품목 검색</label>
        <ItemSearchCombobox onSelect={setSelectedItem} departmentId={departmentId} />
      </div>

      {/* Selected item */}
      {selectedItem && (
        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm">
          <div className="font-medium text-blue-900">{selectedItem.name} ({selectedItem.uom})</div>
          <div className="text-blue-700 mt-1">현재 재고: {selectedItem.stock}개</div>
        </div>
      )}

      {/* Quantity */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">수량</label>
        <input
          type="number"
          className="input w-32"
          min={1}
          value={qty}
          onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
        />
      </div>

      {/* Note */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-1">비고</label>
        <textarea
          className="input w-full"
          rows={2}
          placeholder="비고 사항을 입력하세요 (선택)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {/* Submit */}
      <button
        className="btn-primary"
        onClick={handleSubmit}
        disabled={submitMutation.isPending}
      >
        {submitMutation.isPending ? '등록 중...' : '대여 등록'}
      </button>
    </div>
  );
}

/* ─── Tab 2: 대여현황 ─── */
function LoanStatusList({
  toast,
  queryClient,
}: {
  toast: { success: (m: string) => void; error: (m: string) => void };
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [statusFilter, setStatusFilter] = useState<LoanStatus>('');
  const [returnModal, setReturnModal] = useState<any | null>(null);
  const [returnQty, setReturnQty] = useState(0);
  const [reverseTarget, setReverseTarget] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['loans', statusFilter],
    queryFn: () =>
      apiClient
        .get('/api/usage/loans', {
          params: { status: statusFilter || undefined },
        })
        .then((r) => r.data),
  });

  const returnMutation = useMutation({
    mutationFn: ({ id, returned_qty }: { id: string; returned_qty: number }) =>
      apiClient.put(`/api/usage/loans/${id}/return`, { returned_qty }).then((r) => r.data),
    onSuccess: () => {
      toast.success('반납 처리가 완료되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['loans'] });
      setReturnModal(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '반납 처리에 실패했습니다.');
    },
  });

  const reverseMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient.put(`/api/usage/loans/${id}/reverse`).then((r) => r.data),
    onSuccess: () => {
      toast.success('대여가 취소되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['loans'] });
      setReverseTarget(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '취소에 실패했습니다.');
      setReverseTarget(null);
    },
  });

  const statusLabels: Record<string, string> = {
    ACTIVE: '대여중',
    RETURNED: '반납완료',
    REVERSED: '취소',
  };

  const columns = [
    {
      key: 'item',
      label: '품목',
      render: (r: any) => r.item?.name || r.item_id,
    },
    { key: 'qty', label: '수량' },
    {
      key: 'from_dept',
      label: '빌려준곳',
      render: (r: any) => r.from_department?.name || r.from_dept_id,
    },
    {
      key: 'to_dept',
      label: '빌린곳',
      render: (r: any) => r.to_department?.name || r.to_dept_id,
    },
    {
      key: 'created_at',
      label: '대여일',
      render: (r: any) =>
        r.created_at ? new Date(r.created_at).toLocaleDateString('ko-KR') : '-',
    },
    {
      key: 'status',
      label: '상태',
      render: (r: any) => (
        <span
          className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
            r.status === 'ACTIVE'
              ? 'bg-blue-100 text-blue-700'
              : r.status === 'RETURNED'
                ? 'bg-green-100 text-green-700'
                : 'bg-gray-100 text-gray-600'
          }`}
        >
          {statusLabels[r.status] || r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (r: any) =>
        r.status === 'ACTIVE' ? (
          <div className="flex gap-1">
            <button
              className="btn-primary text-xs px-2 py-1"
              onClick={(e) => {
                e.stopPropagation();
                setReturnModal(r);
                setReturnQty(r.qty);
              }}
            >
              반납
            </button>
            <button
              className="btn-danger text-xs px-2 py-1"
              onClick={(e) => {
                e.stopPropagation();
                setReverseTarget(r.id);
              }}
            >
              취소
            </button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="card">
      <h2 className="text-lg font-semibold mb-4">대여 현황</h2>

      {/* Status filter */}
      <div className="mb-4">
        <select
          className="input w-48 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as LoanStatus)}
        >
          <option value="">전체</option>
          <option value="ACTIVE">대여중</option>
          <option value="RETURNED">반납완료</option>
          <option value="REVERSED">취소</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={data?.items || []}
        loading={isLoading}
        emptyMessage="대여 내역이 없습니다."
        total={data?.total}
        page={data?.page}
        limit={data?.limit}
      />

      {/* Return modal */}
      <Modal
        isOpen={!!returnModal}
        onClose={() => setReturnModal(null)}
        title="반납 처리"
        size="sm"
      >
        {returnModal && (
          <div>
            <div className="mb-3 text-sm text-gray-600">
              <p>품목: {returnModal.item?.name || returnModal.item_id}</p>
              <p>대여 수량: {returnModal.qty}개</p>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">반납 수량</label>
              <input
                type="number"
                className="input w-32"
                min={1}
                max={returnModal.qty}
                value={returnQty}
                onChange={(e) => setReturnQty(Math.max(1, parseInt(e.target.value) || 1))}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setReturnModal(null)}>
                닫기
              </button>
              <button
                className="btn-primary"
                onClick={() =>
                  returnMutation.mutate({
                    id: returnModal.id,
                    returned_qty: returnQty,
                  })
                }
                disabled={returnMutation.isPending}
              >
                {returnMutation.isPending ? '처리 중...' : '반납 확인'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reverse confirmation modal */}
      <Modal
        isOpen={!!reverseTarget}
        onClose={() => setReverseTarget(null)}
        title="대여 취소 확인"
        size="sm"
      >
        <p className="text-sm text-gray-600 mb-4">이 대여를 취소하시겠습니까?</p>
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setReverseTarget(null)}>
            아니오
          </button>
          <button
            className="btn-danger"
            onClick={() => reverseTarget && reverseMutation.mutate(reverseTarget)}
            disabled={reverseMutation.isPending}
          >
            {reverseMutation.isPending ? '처리 중...' : '취소 확인'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
