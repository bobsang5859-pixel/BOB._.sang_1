import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';

interface QueueItem {
  id: string;
  so_no: string;
  department_id: string;
  department?: { name: string };
  items: StockOutDetailItem[];
  issued_at: string;
  created_at: string;
}

interface StockOutDetailItem {
  id: string;
  item_id: string;
  item?: { name: string; uom: string };
  issued_qty: number;
  received_qty?: number;
}

type SlaStatus = 'normal' | 'warning' | 'exceeded';

function calcSla(issuedAt: string): { hours: number; status: SlaStatus; label: string } {
  const diff = Date.now() - new Date(issuedAt).getTime();
  const hours = diff / (1000 * 60 * 60);

  if (hours < 20) return { hours, status: 'normal', label: '정상' };
  if (hours <= 24) return { hours, status: 'warning', label: '임박' };
  return { hours, status: 'exceeded', label: 'SLA 초과' };
}

function formatElapsed(issuedAt: string): string {
  const diff = Date.now() - new Date(issuedAt).getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}시간 ${minutes}분`;
  return `${minutes}분`;
}

const slaDotClass: Record<SlaStatus, string> = {
  normal: 'bg-green-500',
  warning: 'bg-yellow-400',
  exceeded: 'bg-red-500',
};

const slaTextClass: Record<SlaStatus, string> = {
  normal: 'text-green-700',
  warning: 'text-yellow-700',
  exceeded: 'text-red-700',
};

export default function ReceiptCheckPage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();

  const isSystemAdmin = user?.permissions?.includes('SYSTEM_ADMIN');
  const [deptFilter, setDeptFilter] = useState(isSystemAdmin ? '' : user?.department_id || '');
  const [selectedSo, setSelectedSo] = useState<QueueItem | null>(null);
  const [confirmItems, setConfirmItems] = useState<
    { id: string; received_qty: number }[]
  >([]);

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () =>
      apiClient.get('/api/departments').then((r) => r.data?.items || r.data || []),
    enabled: !!isSystemAdmin,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['receipt-queue', deptFilter],
    queryFn: () =>
      apiClient
        .get('/api/stock-out/queue', {
          params: { department_id: deptFilter || undefined },
        })
        .then((r) => r.data),
    refetchInterval: 60000, // auto-refresh every minute for SLA tracking
  });

  const confirmMutation = useMutation({
    mutationFn: ({ soId, items }: { soId: string; items: { id: string; received_qty: number }[] }) =>
      apiClient
        .post(`/api/stock-out/${soId}/confirm-receipt-batch`, { items })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success('수령 확인이 완료되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['receipt-queue'] });
      setSelectedSo(null);
      setConfirmItems([]);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '수령 확인에 실패했습니다.');
    },
  });

  const handleRowClick = (row: QueueItem) => {
    setSelectedSo(row);
    setConfirmItems(
      row.items.map((item) => ({
        id: item.id,
        received_qty: item.issued_qty,
      })),
    );
  };

  const handleReceivedQtyChange = (itemId: string, qty: number) => {
    setConfirmItems((prev) =>
      prev.map((ci) => (ci.id === itemId ? { ...ci, received_qty: Math.max(0, qty) } : ci)),
    );
  };

  const handleConfirm = () => {
    if (!selectedSo) return;
    confirmMutation.mutate({ soId: selectedSo.id, items: confirmItems });
  };

  const columns = [
    { key: 'so_no', label: '불출번호' },
    {
      key: 'items_count',
      label: '품목수',
      render: (r: QueueItem) => r.items?.length || 0,
    },
    {
      key: 'issued_at',
      label: '불출일',
      render: (r: QueueItem) => {
        const date = r.issued_at || r.created_at;
        return date
          ? new Date(date).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })
          : '-';
      },
    },
    {
      key: 'elapsed',
      label: '경과시간',
      render: (r: QueueItem) => {
        const date = r.issued_at || r.created_at;
        return date ? formatElapsed(date) : '-';
      },
    },
    {
      key: 'sla',
      label: 'SLA 상태',
      render: (r: QueueItem) => {
        const date = r.issued_at || r.created_at;
        if (!date) return '-';
        const sla = calcSla(date);
        return (
          <div className="flex items-center gap-1.5">
            <span className={`inline-block w-2.5 h-2.5 rounded-full ${slaDotClass[sla.status]}`} />
            <span className={`text-xs font-medium ${slaTextClass[sla.status]}`}>
              {sla.label}
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">수량 검수</h1>
        <p className="page-subtitle">불출 수령 확인 대기 목록</p>
      </div>

      <div className="card">
        {/* Department filter */}
        {isSystemAdmin && (
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">부서 필터</label>
            <select
              className="input w-56 text-sm"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="">전체 부서</option>
              {(departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <DataTable
          columns={columns}
          data={data?.items || data || []}
          loading={isLoading}
          emptyMessage="수령 대기 중인 불출이 없습니다."
          onRowClick={handleRowClick}
        />
      </div>

      {/* Receipt confirm modal */}
      <Modal
        isOpen={!!selectedSo}
        onClose={() => {
          setSelectedSo(null);
          setConfirmItems([]);
        }}
        title={`수령 확인 - ${selectedSo?.so_no || ''}`}
        size="lg"
      >
        {selectedSo && (
          <div>
            <div className="mb-4 text-sm text-gray-500">
              불출일:{' '}
              {new Date(selectedSo.issued_at || selectedSo.created_at).toLocaleString('ko-KR')}
            </div>

            <div className="overflow-x-auto mb-6">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>품목명</th>
                    <th>단위</th>
                    <th>불출 수량</th>
                    <th>수령 수량</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedSo.items.map((item) => {
                    const ci = confirmItems.find((c) => c.id === item.id);
                    return (
                      <tr key={item.id}>
                        <td className="text-sm">{item.item?.name || item.item_id}</td>
                        <td className="text-sm text-gray-500">{item.item?.uom || '-'}</td>
                        <td className="text-sm">{item.issued_qty}</td>
                        <td>
                          <input
                            type="number"
                            className="input w-20 text-sm"
                            min={0}
                            max={item.issued_qty}
                            value={ci?.received_qty ?? item.issued_qty}
                            onChange={(e) =>
                              handleReceivedQtyChange(
                                item.id,
                                parseInt(e.target.value) || 0,
                              )
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mismatch warning */}
            {confirmItems.some((ci) => {
              const original = selectedSo.items.find((i) => i.id === ci.id);
              return original && ci.received_qty !== original.issued_qty;
            }) && (
              <div className="mb-4 p-3 bg-yellow-50 border border-yellow-300 rounded-lg text-sm text-yellow-800">
                불출 수량과 수령 수량이 다른 품목이 있습니다. 확인 후 진행해주세요.
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                className="btn-secondary"
                onClick={() => {
                  setSelectedSo(null);
                  setConfirmItems([]);
                }}
              >
                닫기
              </button>
              <button
                className="btn-primary"
                onClick={handleConfirm}
                disabled={confirmMutation.isPending}
              >
                {confirmMutation.isPending ? '처리 중...' : '수령확인'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ToastContainer />
    </div>
  );
}
