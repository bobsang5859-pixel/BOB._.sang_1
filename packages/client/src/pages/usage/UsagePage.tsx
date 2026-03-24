import React, { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import ItemSearchCombobox from '../../components/ItemSearchCombobox';
import type { Item, Patient } from '../../types';

type Tab = 'single' | 'batch' | 'history';
type UsageType = 'PATIENT' | 'COMMON';
type Reason = '처치' | '교환' | '폐기' | '기타';

interface ItemWithStock extends Item {
  stock: number;
}

interface BatchItem extends ItemWithStock {
  qty: number;
}

export default function UsagePage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [activeTab, setActiveTab] = useState<Tab>('single');

  const tabs: { key: Tab; label: string }[] = [
    { key: 'single', label: '단일등록' },
    { key: 'batch', label: '일괄등록' },
    { key: 'history', label: '사용이력' },
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">사용 등록</h1>
        <p className="page-subtitle">소모품 사용 등록 및 이력 관리</p>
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

      {activeTab === 'single' && <SingleRegistration departmentId={user?.department_id} toast={toast} queryClient={queryClient} />}
      {activeTab === 'batch' && <BatchRegistration departmentId={user?.department_id} toast={toast} queryClient={queryClient} />}
      {activeTab === 'history' && <UsageHistory departmentId={user?.department_id} toast={toast} queryClient={queryClient} />}

      <ToastContainer />
    </div>
  );
}

/* ─── Tab 1: 단일등록 ─── */
function SingleRegistration({
  departmentId,
  toast,
  queryClient,
}: {
  departmentId?: string;
  toast: { success: (m: string) => void; error: (m: string) => void };
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [selectedItem, setSelectedItem] = useState<ItemWithStock | null>(null);
  const [qty, setQty] = useState(1);
  const [usageType, setUsageType] = useState<UsageType>('PATIENT');
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [reason, setReason] = useState<Reason>('처치');
  const [note, setNote] = useState('');

  const debouncedPatientSearch = useDebounce(patientSearch, 300);

  const { data: patients } = useQuery({
    queryKey: ['patient-search', departmentId, debouncedPatientSearch],
    queryFn: () =>
      apiClient
        .get('/api/patients', {
          params: { department_id: departmentId, status: 'ADMITTED', search: debouncedPatientSearch },
        })
        .then((r) => r.data?.items || r.data || []),
    enabled: usageType === 'PATIENT' && debouncedPatientSearch.length >= 1,
  });

  const submitMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post('/api/usage', payload).then((r) => r.data),
    onSuccess: () => {
      toast.success('사용 등록이 완료되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['usage-history'] });
      setSelectedItem(null);
      setQty(1);
      setSelectedPatient(null);
      setPatientSearch('');
      setNote('');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '사용 등록에 실패했습니다.');
    },
  });

  const handleSubmit = () => {
    if (!selectedItem) {
      toast.error('품목을 선택해주세요.');
      return;
    }
    if (qty <= 0) {
      toast.error('수량은 1 이상이어야 합니다.');
      return;
    }
    if (usageType === 'PATIENT' && !selectedPatient) {
      toast.error('환자를 선택해주세요.');
      return;
    }

    submitMutation.mutate({
      item_id: selectedItem.id,
      department_id: departmentId,
      patient_id: usageType === 'PATIENT' ? selectedPatient?.id : null,
      qty,
      reason,
      used_at: new Date().toISOString(),
      note: note || undefined,
    });
  };

  return (
    <div className="card max-w-2xl">
      <h2 className="text-lg font-semibold mb-4">단일 사용 등록</h2>

      {/* Item search */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">품목 검색</label>
        <ItemSearchCombobox onSelect={setSelectedItem} departmentId={departmentId} />
      </div>

      {/* Selected item display */}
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

      {/* Usage type */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">사용 구분</label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="usageType"
              checked={usageType === 'PATIENT'}
              onChange={() => setUsageType('PATIENT')}
              className="text-blue-600"
            />
            <span className="text-sm">환자사용</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="usageType"
              checked={usageType === 'COMMON'}
              onChange={() => setUsageType('COMMON')}
              className="text-blue-600"
            />
            <span className="text-sm">공용사용</span>
          </label>
        </div>
      </div>

      {/* Patient search */}
      {usageType === 'PATIENT' && (
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">환자 검색</label>
          {selectedPatient ? (
            <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-lg text-sm">
              <span className="font-medium text-green-900">
                {selectedPatient.name} ({selectedPatient.patient_no})
              </span>
              {selectedPatient.room_no && (
                <span className="text-green-700">
                  {selectedPatient.room_no}호 {selectedPatient.bed_no && `${selectedPatient.bed_no}번`}
                </span>
              )}
              <button
                type="button"
                className="ml-auto text-green-600 hover:text-green-800 text-xs"
                onClick={() => {
                  setSelectedPatient(null);
                  setPatientSearch('');
                }}
              >
                변경
              </button>
            </div>
          ) : (
            <div className="relative">
              <input
                type="text"
                className="input w-full"
                placeholder="환자명 또는 환자번호를 검색하세요"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
              />
              {patients && patients.length > 0 && patientSearch.length >= 1 && (
                <div className="absolute z-30 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {patients.map((p: Patient) => (
                    <button
                      key={p.id}
                      type="button"
                      className="w-full text-left px-4 py-2 hover:bg-blue-50 text-sm border-b border-gray-100 last:border-b-0"
                      onClick={() => {
                        setSelectedPatient(p);
                        setPatientSearch('');
                      }}
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="text-gray-500 ml-2">({p.patient_no})</span>
                      {p.room_no && (
                        <span className="text-gray-400 ml-2">
                          {p.room_no}호 {p.bed_no && `${p.bed_no}번`}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Reason */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">사유</label>
        <select
          className="input w-48"
          value={reason}
          onChange={(e) => setReason(e.target.value as Reason)}
        >
          <option value="처치">처치</option>
          <option value="교환">교환</option>
          <option value="폐기">폐기</option>
          <option value="기타">기타</option>
        </select>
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
        {submitMutation.isPending ? '등록 중...' : '사용 등록'}
      </button>
    </div>
  );
}

/* ─── Tab 2: 일괄등록 ─── */
function BatchRegistration({
  departmentId,
  toast,
  queryClient,
}: {
  departmentId?: string;
  toast: { success: (m: string) => void; error: (m: string) => void };
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [usageType, setUsageType] = useState<UsageType>('COMMON');
  const [reason, setReason] = useState<Reason>('처치');
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const debouncedPatientSearch = useDebounce(patientSearch, 300);

  const { data: patients } = useQuery({
    queryKey: ['patient-search-batch', departmentId, debouncedPatientSearch],
    queryFn: () =>
      apiClient
        .get('/api/patients', {
          params: { department_id: departmentId, status: 'ADMITTED', search: debouncedPatientSearch },
        })
        .then((r) => r.data?.items || r.data || []),
    enabled: usageType === 'PATIENT' && debouncedPatientSearch.length >= 1,
  });

  const handleAddItem = (item: ItemWithStock) => {
    if (batchItems.some((b) => b.id === item.id)) {
      toast.error('이미 추가된 품목입니다.');
      return;
    }
    setBatchItems((prev) => [...prev, { ...item, qty: 1 }]);
  };

  const handleQtyChange = (itemId: string, qty: number) => {
    setBatchItems((prev) =>
      prev.map((b) => (b.id === itemId ? { ...b, qty: Math.max(1, qty) } : b)),
    );
  };

  const handleRemoveItem = (itemId: string) => {
    setBatchItems((prev) => prev.filter((b) => b.id !== itemId));
  };

  const handleBatchSubmit = async () => {
    if (batchItems.length === 0) {
      toast.error('등록할 품목을 추가해주세요.');
      return;
    }
    if (usageType === 'PATIENT' && !selectedPatient) {
      toast.error('환자를 선택해주세요.');
      return;
    }

    setIsSubmitting(true);
    let successCount = 0;
    let failCount = 0;

    for (const item of batchItems) {
      try {
        await apiClient.post('/api/usage', {
          item_id: item.id,
          department_id: departmentId,
          patient_id: usageType === 'PATIENT' ? selectedPatient?.id : null,
          qty: item.qty,
          reason,
          used_at: new Date().toISOString(),
        });
        successCount++;
      } catch {
        failCount++;
      }
    }

    setIsSubmitting(false);
    queryClient.invalidateQueries({ queryKey: ['usage-history'] });

    if (failCount === 0) {
      toast.success(`${successCount}건 일괄 등록이 완료되었습니다.`);
      setBatchItems([]);
      setSelectedPatient(null);
      setPatientSearch('');
    } else {
      toast.error(`성공: ${successCount}건, 실패: ${failCount}건`);
    }
  };

  return (
    <div className="card">
      <h2 className="text-lg font-semibold mb-4">일괄 사용 등록</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* Usage type */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">사용 구분</label>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={usageType === 'PATIENT'}
                onChange={() => setUsageType('PATIENT')}
              />
              <span className="text-sm">환자사용</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={usageType === 'COMMON'}
                onChange={() => setUsageType('COMMON')}
              />
              <span className="text-sm">공용사용</span>
            </label>
          </div>
        </div>

        {/* Reason */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">사유</label>
          <select
            className="input w-48"
            value={reason}
            onChange={(e) => setReason(e.target.value as Reason)}
          >
            <option value="처치">처치</option>
            <option value="교환">교환</option>
            <option value="폐기">폐기</option>
            <option value="기타">기타</option>
          </select>
        </div>
      </div>

      {/* Patient search (batch) */}
      {usageType === 'PATIENT' && (
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-1">환자 검색</label>
          {selectedPatient ? (
            <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-lg text-sm">
              <span className="font-medium text-green-900">
                {selectedPatient.name} ({selectedPatient.patient_no})
              </span>
              <button
                type="button"
                className="ml-auto text-green-600 hover:text-green-800 text-xs"
                onClick={() => {
                  setSelectedPatient(null);
                  setPatientSearch('');
                }}
              >
                변경
              </button>
            </div>
          ) : (
            <div className="relative">
              <input
                type="text"
                className="input w-full max-w-md"
                placeholder="환자명 또는 환자번호"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
              />
              {patients && patients.length > 0 && patientSearch.length >= 1 && (
                <div className="absolute z-30 mt-1 w-full max-w-md bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {patients.map((p: Patient) => (
                    <button
                      key={p.id}
                      type="button"
                      className="w-full text-left px-4 py-2 hover:bg-blue-50 text-sm border-b border-gray-100 last:border-b-0"
                      onClick={() => {
                        setSelectedPatient(p);
                        setPatientSearch('');
                      }}
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="text-gray-500 ml-2">({p.patient_no})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Item search */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">품목 추가</label>
        <div className="max-w-md">
          <ItemSearchCombobox onSelect={handleAddItem} departmentId={departmentId} />
        </div>
      </div>

      {/* Batch items table */}
      {batchItems.length > 0 && (
        <div className="mb-6 overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>품목명</th>
                <th>재고</th>
                <th>수량</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {batchItems.map((item) => (
                <tr key={item.id}>
                  <td className="text-sm">
                    {item.name} <span className="text-gray-400">({item.uom})</span>
                  </td>
                  <td className="text-sm">{item.stock}개</td>
                  <td>
                    <input
                      type="number"
                      className="input w-20 text-sm"
                      min={1}
                      value={item.qty}
                      onChange={(e) =>
                        handleQtyChange(item.id, parseInt(e.target.value) || 1)
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="btn-danger text-xs px-2 py-1"
                      onClick={() => handleRemoveItem(item.id)}
                    >
                      삭제
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <button
        className="btn-primary"
        onClick={handleBatchSubmit}
        disabled={isSubmitting || batchItems.length === 0}
      >
        {isSubmitting ? '등록 중...' : `일괄 등록 (${batchItems.length}건)`}
      </button>
    </div>
  );
}

/* ─── Tab 3: 사용이력 ─── */
function UsageHistory({
  departmentId,
  toast,
  queryClient,
}: {
  departmentId?: string;
  toast: { success: (m: string) => void; error: (m: string) => void };
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [deptFilter, setDeptFilter] = useState(departmentId || '');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['usage-history', dateFrom, dateTo, deptFilter, page],
    queryFn: () =>
      apiClient
        .get('/api/usage', {
          params: {
            date_from: dateFrom,
            date_to: dateTo,
            department_id: deptFilter || undefined,
            page,
            limit: 20,
          },
        })
        .then((r) => r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/usage/${id}`).then((r) => r.data),
    onSuccess: () => {
      toast.success('사용 기록이 취소되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['usage-history'] });
      setDeleteTarget(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '취소에 실패했습니다.');
      setDeleteTarget(null);
    },
  });

  const isToday = (dateStr: string) => {
    const today = new Date().toISOString().slice(0, 10);
    return dateStr?.slice(0, 10) === today;
  };

  const columns = [
    {
      key: 'used_at',
      label: '일시',
      render: (r: any) =>
        r.used_at ? new Date(r.used_at).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-',
    },
    {
      key: 'item',
      label: '품목',
      render: (r: any) => r.item?.name || r.item_id,
    },
    { key: 'qty', label: '수량' },
    {
      key: 'patient',
      label: '환자',
      render: (r: any) => r.patient?.name || (r.patient_id ? r.patient_id : '공용'),
    },
    { key: 'reason', label: '사유' },
    {
      key: 'registrant',
      label: '등록자',
      render: (r: any) => r.registrant?.display_name || r.created_by || '-',
    },
    {
      key: 'actions',
      label: '',
      render: (r: any) =>
        isToday(r.used_at) ? (
          <button
            className="btn-danger text-xs px-2 py-1"
            onClick={(e) => {
              e.stopPropagation();
              setDeleteTarget(r.id);
            }}
          >
            취소
          </button>
        ) : null,
    },
  ];

  return (
    <div className="card">
      <h2 className="text-lg font-semibold mb-4">사용 이력</h2>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div>
          <label className="block text-xs text-gray-500 mb-1">시작일</label>
          <input
            type="date"
            className="input text-sm"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">종료일</label>
          <input
            type="date"
            className="input text-sm"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">부서</label>
          <input
            type="text"
            className="input text-sm w-40"
            placeholder="부서 ID"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data?.items || []}
        loading={isLoading}
        emptyMessage="사용 이력이 없습니다."
        total={data?.total}
        page={page}
        limit={20}
        onPageChange={setPage}
      />

      {/* Delete confirmation modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="사용 취소 확인"
        size="sm"
      >
        <p className="text-sm text-gray-600 mb-4">이 사용 기록을 취소하시겠습니까?</p>
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setDeleteTarget(null)}>
            아니오
          </button>
          <button
            className="btn-danger"
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
            disabled={deleteMutation.isPending}
          >
            {deleteMutation.isPending ? '처리 중...' : '취소 확인'}
          </button>
        </div>
      </Modal>
    </div>
  );
}

/* ─── Utility ─── */
function useDebounce(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
