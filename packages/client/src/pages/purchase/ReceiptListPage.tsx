import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type TabId = 'all' | 'register' | 'pending' | 'confirmed' | 'diff' | 'reversed' | 'followup';

interface ReceiptItem {
  id: string;
  item_id: string;
  item_name: string;
  ordered_qty: number;
  received_qty: number;
  confirmed_qty?: number;
  unit_price: number;
  diff_note?: string;
  location_id?: string;
}

interface Receipt {
  id: string;
  gr_no: string;
  purchase_order?: { po_no: string; vendor?: { name: string } };
  vendor_name?: string;
  items: ReceiptItem[];
  received_at: string;
  status: string;
  diff_count: number;
  note?: string;
}

interface PurchaseOrder {
  id: string;
  po_no: string;
  vendor?: { name: string };
  vendor_id: string;
  items: POItem[];
  status: string;
  created_at: string;
}

interface POItem {
  id: string;
  item_id: string;
  item_name: string;
  ordered_qty: number;
  unit_price: number;
}

interface FollowUp {
  id: string;
  goods_receipt_id: string;
  item_id: string;
  item_name?: string;
  missing_qty: number;
  status: string;
  note?: string;
  created_at: string;
}

interface Location {
  id: string;
  name: string;
}

/* ------------------------------------------------------------------ */
/*  Tab config                                                         */
/* ------------------------------------------------------------------ */

const tabs: { id: TabId; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'register', label: '등록' },
  { id: 'pending', label: '대기' },
  { id: 'confirmed', label: '확인' },
  { id: 'diff', label: '차이확인' },
  { id: 'reversed', label: '반송' },
  { id: 'followup', label: '후속처리' },
];

const tabStatusMap: Record<string, string | undefined> = {
  all: undefined,
  pending: 'PENDING',
  confirmed: 'CONFIRMED',
  diff: 'DIFF_CONFIRMED',
  reversed: 'REVERSED',
};

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

export default function ReceiptListPage() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();

  const [activeTab, setActiveTab] = useState<TabId>('all');
  const [page, setPage] = useState(1);
  const limit = 20;

  // Modals
  const [confirmModal, setConfirmModal] = useState<Receipt | null>(null);
  const [detailModal, setDetailModal] = useState<Receipt | null>(null);
  const [followUpModal, setFollowUpModal] = useState<FollowUp | null>(null);

  /* ---------- helpers ---------- */
  const switchTab = (id: TabId) => {
    setActiveTab(id);
    setPage(1);
  };

  /* ================================================================ */
  /*  Receipt List (all / pending / confirmed / diff / reversed)       */
  /* ================================================================ */

  const isListTab = !['register', 'followup'].includes(activeTab);
  const statusParam = tabStatusMap[activeTab];

  const receiptsQuery = useQuery({
    queryKey: ['receipts', activeTab, page],
    queryFn: () =>
      apiClient
        .get('/api/receipts', {
          params: { status: statusParam, page, limit },
        })
        .then((r) => r.data),
    enabled: isListTab,
  });

  const receiptColumns = [
    { key: 'gr_no', label: '입하번호', sortable: true },
    {
      key: 'po_no',
      label: '발주번호',
      render: (r: Receipt) => r.purchase_order?.po_no || '-',
    },
    {
      key: 'vendor',
      label: '업체명',
      render: (r: Receipt) =>
        r.purchase_order?.vendor?.name || r.vendor_name || '-',
    },
    {
      key: 'items_count',
      label: '품목수',
      render: (r: Receipt) => r.items?.length ?? 0,
    },
    {
      key: 'received_at',
      label: '입하일',
      render: (r: Receipt) =>
        r.received_at
          ? new Date(r.received_at).toLocaleDateString('ko-KR')
          : '-',
    },
    {
      key: 'status',
      label: '상태',
      render: (r: Receipt) => <StatusBadge status={r.status} type="receipt" />,
    },
    {
      key: 'diff_count',
      label: '차이건수',
      render: (r: Receipt) => (
        <span className={r.diff_count > 0 ? 'text-red-600 font-semibold' : ''}>
          {r.diff_count ?? 0}
        </span>
      ),
    },
  ];

  const handleRowClick = (r: Receipt) => {
    if (r.status === 'PENDING') {
      setConfirmModal(r);
    } else {
      setDetailModal(r);
    }
  };

  /* ================================================================ */
  /*  Registration Form                                                */
  /* ================================================================ */

  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [regItems, setRegItems] = useState<
    {
      item_id: string;
      item_name: string;
      ordered_qty: number;
      received_qty: number;
      unit_price: number;
      location_id: string;
    }[]
  >([]);
  const [regNote, setRegNote] = useState('');

  // Fetch POs available for receipt
  const posQuery = useQuery({
    queryKey: ['purchase-orders-for-receipt'],
    queryFn: async () => {
      const [sent, partial] = await Promise.all([
        apiClient.get('/api/purchase-orders', { params: { status: 'SENT', limit: 100 } }).then((r) => r.data),
        apiClient.get('/api/purchase-orders', { params: { status: 'PARTIAL_RECEIVED', limit: 100 } }).then((r) => r.data),
      ]);
      return [...(sent.items || []), ...(partial.items || [])] as PurchaseOrder[];
    },
    enabled: activeTab === 'register' && regStep === 1,
  });

  // Fetch locations
  const locationsQuery = useQuery({
    queryKey: ['inventory-locations'],
    queryFn: () =>
      apiClient.get('/api/inventory/locations').then((r) => r.data),
    enabled: activeTab === 'register' && regStep === 2,
  });
  const locations: Location[] = locationsQuery.data?.items || locationsQuery.data || [];

  const selectPO = async (po: PurchaseOrder) => {
    try {
      const res = await apiClient.get(`/api/purchase-orders/${po.id}`);
      const full: PurchaseOrder = res.data;
      setSelectedPO(full);
      setRegItems(
        (full.items || []).map((it) => ({
          item_id: it.item_id || it.id,
          item_name: it.item_name,
          ordered_qty: it.ordered_qty,
          received_qty: it.ordered_qty,
          unit_price: it.unit_price,
          location_id: '',
        })),
      );
      setRegStep(2);
    } catch {
      toast.error('발주 정보를 불러올 수 없습니다.');
    }
  };

  const startStandaloneReceipt = () => {
    setSelectedPO(null);
    setRegItems([
      {
        item_id: '',
        item_name: '',
        ordered_qty: 0,
        received_qty: 0,
        unit_price: 0,
        location_id: '',
      },
    ]);
    setRegStep(2);
  };

  const updateRegItem = (
    idx: number,
    field: string,
    value: string | number,
  ) => {
    setRegItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)),
    );
  };

  const addRegItem = () => {
    setRegItems((prev) => [
      ...prev,
      {
        item_id: '',
        item_name: '',
        ordered_qty: 0,
        received_qty: 0,
        unit_price: 0,
        location_id: '',
      },
    ]);
  };

  const removeRegItem = (idx: number) => {
    setRegItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const submitReceipt = useMutation({
    mutationFn: () =>
      apiClient
        .post('/api/receipts', {
          purchase_order_id: selectedPO?.id || undefined,
          note: regNote || undefined,
          items: regItems.map((it) => ({
            item_id: it.item_id,
            received_qty: Number(it.received_qty),
            unit_price: Number(it.unit_price),
            location_id: it.location_id || undefined,
          })),
        })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success('입하가 등록되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['receipts'] });
      setRegStep(1);
      setSelectedPO(null);
      setRegItems([]);
      setRegNote('');
      switchTab('pending');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '입하 등록에 실패했습니다.');
    },
  });

  const poColumns = [
    { key: 'po_no', label: 'PO번호', sortable: true },
    {
      key: 'vendor',
      label: '업체',
      render: (po: PurchaseOrder) => po.vendor?.name || po.vendor_id,
    },
    {
      key: 'items_count',
      label: '품목수',
      render: (po: PurchaseOrder) => po.items?.length ?? 0,
    },
    {
      key: 'created_at',
      label: '발주일',
      render: (po: PurchaseOrder) =>
        new Date(po.created_at).toLocaleDateString('ko-KR'),
    },
    {
      key: 'status',
      label: '상태',
      render: (po: PurchaseOrder) => <StatusBadge status={po.status} type="po" />,
    },
  ];

  /* ================================================================ */
  /*  Confirm Modal                                                    */
  /* ================================================================ */

  const [confirmItems, setConfirmItems] = useState<
    {
      item_id: string;
      item_name: string;
      received_qty: number;
      confirmed_qty: number;
      diff_note: string;
    }[]
  >([]);

  const openConfirmModal = (r: Receipt) => {
    setConfirmItems(
      r.items.map((it) => ({
        item_id: it.id || it.item_id,
        item_name: it.item_name,
        received_qty: it.received_qty,
        confirmed_qty: it.received_qty,
        diff_note: '',
      })),
    );
    setConfirmModal(r);
  };

  const updateConfirmItem = (
    idx: number,
    field: string,
    value: string | number,
  ) => {
    setConfirmItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)),
    );
  };

  const confirmMutation = useMutation({
    mutationFn: () =>
      apiClient
        .put(`/api/receipts/${confirmModal!.id}/confirm`, {
          items: confirmItems.map((it) => ({
            item_id: it.item_id,
            confirmed_qty: Number(it.confirmed_qty),
            diff_note: it.diff_note || undefined,
          })),
        })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success('검수가 확인되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['receipts'] });
      setConfirmModal(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '검수 확인에 실패했습니다.');
    },
  });

  const reverseMutation = useMutation({
    mutationFn: () =>
      apiClient
        .put(`/api/receipts/${confirmModal!.id}/reverse`)
        .then((r) => r.data),
    onSuccess: () => {
      toast.success('반송 처리되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['receipts'] });
      setConfirmModal(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '반송 처리에 실패했습니다.');
    },
  });

  const handleReverse = () => {
    if (window.confirm('정말 반송 처리하시겠습니까? 이 작업은 되돌릴 수 없습니다.')) {
      reverseMutation.mutate();
    }
  };

  /* ================================================================ */
  /*  Follow-up Tab                                                    */
  /* ================================================================ */

  const followUpsQuery = useQuery({
    queryKey: ['receipt-follow-ups'],
    queryFn: () =>
      apiClient.get('/api/receipts/follow-ups').then((r) => r.data),
    enabled: activeTab === 'followup',
  });

  const followUpColumns = [
    { key: 'goods_receipt_id', label: '입하번호' },
    {
      key: 'item',
      label: '품목',
      render: (f: FollowUp) => f.item_name || f.item_id,
    },
    {
      key: 'missing_qty',
      label: '부족수량',
      render: (f: FollowUp) => (
        <span className="text-red-600 font-semibold">{f.missing_qty}</span>
      ),
    },
    {
      key: 'status',
      label: '상태',
      render: (f: FollowUp) => (
        <span
          className={
            f.status === 'OPEN' ? 'badge-yellow' : 'badge-green'
          }
        >
          {f.status === 'OPEN' ? '미처리' : '처리완료'}
        </span>
      ),
    },
    {
      key: 'created_at',
      label: '등록일',
      render: (f: FollowUp) =>
        new Date(f.created_at).toLocaleDateString('ko-KR'),
    },
  ];

  const handleFollowUpClick = (f: FollowUp) => {
    if (f.status === 'OPEN') {
      setFollowUpModal(f);
      setFuResolution('ADDITIONAL_DELIVERY');
      setFuNote('');
    }
  };

  // Follow-up resolve state
  const [fuResolution, setFuResolution] = useState('ADDITIONAL_DELIVERY');
  const [fuNote, setFuNote] = useState('');

  const resolveFollowUp = useMutation({
    mutationFn: () =>
      apiClient
        .put(`/api/receipts/follow-ups/${followUpModal!.id}`, {
          status: 'RESOLVED',
          resolution: fuResolution,
          note: fuNote || undefined,
        })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success('후속처리가 완료되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['receipt-follow-ups'] });
      setFollowUpModal(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '처리에 실패했습니다.');
    },
  });

  /* ================================================================ */
  /*  Render helpers                                                   */
  /* ================================================================ */

  const renderList = () => (
    <div className="card">
      <DataTable
        columns={receiptColumns}
        data={receiptsQuery.data?.items || []}
        total={receiptsQuery.data?.total || 0}
        page={page}
        limit={limit}
        onPageChange={setPage}
        loading={receiptsQuery.isLoading}
        emptyMessage="입하 내역이 없습니다."
        onRowClick={(r: Receipt) => {
          if (r.status === 'PENDING') {
            openConfirmModal(r);
          } else {
            setDetailModal(r);
          }
        }}
      />
    </div>
  );

  const renderRegister = () => {
    if (regStep === 1) {
      return (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">발주 선택</h2>
            <button
              className="btn-secondary"
              onClick={startStandaloneReceipt}
            >
              PO 없이 등록
            </button>
          </div>
          <DataTable
            columns={poColumns}
            data={posQuery.data || []}
            loading={posQuery.isLoading}
            emptyMessage="입하 가능한 발주가 없습니다."
            onRowClick={(po: PurchaseOrder) => selectPO(po)}
          />
        </div>
      );
    }

    // Step 2: Item entry
    return (
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold">입하 등록</h2>
            {selectedPO && (
              <p className="text-sm text-gray-500 mt-1">
                발주: {selectedPO.po_no} / 업체: {selectedPO.vendor?.name || selectedPO.vendor_id}
              </p>
            )}
          </div>
          <button
            className="btn-secondary text-sm"
            onClick={() => {
              setRegStep(1);
              setSelectedPO(null);
              setRegItems([]);
            }}
          >
            뒤로
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>품목명</th>
                {selectedPO && <th>발주수량</th>}
                <th>입하수량</th>
                <th>단가</th>
                <th>위치</th>
                {!selectedPO && <th></th>}
              </tr>
            </thead>
            <tbody>
              {regItems.map((item, idx) => {
                const hasDiff =
                  selectedPO && item.received_qty !== item.ordered_qty;
                return (
                  <tr
                    key={idx}
                    className={hasDiff ? 'bg-yellow-50' : ''}
                  >
                    <td>
                      {selectedPO ? (
                        <span>{item.item_name}</span>
                      ) : (
                        <input
                          type="text"
                          className="input w-full"
                          placeholder="품목 ID"
                          value={item.item_id}
                          onChange={(e) =>
                            updateRegItem(idx, 'item_id', e.target.value)
                          }
                        />
                      )}
                    </td>
                    {selectedPO && (
                      <td className="text-right text-gray-500">
                        {item.ordered_qty}
                      </td>
                    )}
                    <td>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          className="input w-24 text-right"
                          min={0}
                          value={item.received_qty}
                          onChange={(e) =>
                            updateRegItem(
                              idx,
                              'received_qty',
                              Number(e.target.value),
                            )
                          }
                        />
                        {hasDiff && (
                          <span className="text-yellow-600" title="발주 수량과 다릅니다">
                            &#9888;
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <input
                        type="number"
                        className="input w-28 text-right"
                        min={0}
                        value={item.unit_price}
                        onChange={(e) =>
                          updateRegItem(
                            idx,
                            'unit_price',
                            Number(e.target.value),
                          )
                        }
                      />
                    </td>
                    <td>
                      <select
                        className="input w-32"
                        value={item.location_id}
                        onChange={(e) =>
                          updateRegItem(idx, 'location_id', e.target.value)
                        }
                      >
                        <option value="">선택</option>
                        {locations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    {!selectedPO && (
                      <td>
                        <button
                          className="btn-danger text-xs px-2 py-1"
                          onClick={() => removeRegItem(idx)}
                          disabled={regItems.length <= 1}
                        >
                          삭제
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!selectedPO && (
          <button
            className="btn-secondary text-sm mt-2"
            onClick={addRegItem}
          >
            + 품목 추가
          </button>
        )}

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            비고
          </label>
          <textarea
            className="input w-full"
            rows={3}
            placeholder="비고 사항을 입력하세요"
            value={regNote}
            onChange={(e) => setRegNote(e.target.value)}
          />
        </div>

        <div className="flex justify-end mt-4 gap-2">
          <button
            className="btn-secondary"
            onClick={() => {
              setRegStep(1);
              setSelectedPO(null);
              setRegItems([]);
            }}
          >
            취소
          </button>
          <button
            className="btn-primary"
            disabled={
              submitReceipt.isPending ||
              regItems.length === 0 ||
              regItems.some((it) => it.received_qty <= 0)
            }
            onClick={() => submitReceipt.mutate()}
          >
            {submitReceipt.isPending ? '등록 중...' : '입하 등록'}
          </button>
        </div>
      </div>
    );
  };

  const renderFollowUp = () => (
    <div className="card">
      <DataTable
        columns={followUpColumns}
        data={followUpsQuery.data?.items || followUpsQuery.data || []}
        loading={followUpsQuery.isLoading}
        emptyMessage="후속처리 내역이 없습니다."
        onRowClick={handleFollowUpClick}
      />
    </div>
  );

  /* ================================================================ */
  /*  JSX                                                              */
  /* ================================================================ */

  return (
    <div>
      <ToastContainer />

      {/* Page header */}
      <div className="page-header">
        <h1 className="page-title">입하 관리</h1>
        <p className="page-subtitle">입하 등록 및 검수 확인</p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 mb-4 border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => switchTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Error */}
      {isListTab && receiptsQuery.error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          데이터를 불러오는 중 오류가 발생했습니다.
        </div>
      )}

      {/* Tab content */}
      {activeTab === 'register' && renderRegister()}
      {activeTab === 'followup' && renderFollowUp()}
      {isListTab && renderList()}

      {/* ---- Confirm Modal ---- */}
      <Modal
        isOpen={!!confirmModal}
        onClose={() => setConfirmModal(null)}
        title="검수 확인"
        size="lg"
      >
        {confirmModal && (
          <div>
            <div className="mb-4 text-sm text-gray-600 space-y-1">
              <p>
                <span className="font-medium">GR번호:</span>{' '}
                {confirmModal.gr_no}
              </p>
              <p>
                <span className="font-medium">PO번호:</span>{' '}
                {confirmModal.purchase_order?.po_no || '-'}
              </p>
              <p>
                <span className="font-medium">업체명:</span>{' '}
                {confirmModal.purchase_order?.vendor?.name ||
                  confirmModal.vendor_name ||
                  '-'}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>품목명</th>
                    <th>입하수량</th>
                    <th>확인수량</th>
                    <th>차이</th>
                    <th>차이사유</th>
                  </tr>
                </thead>
                <tbody>
                  {confirmItems.map((item, idx) => {
                    const diff = item.confirmed_qty - item.received_qty;
                    return (
                      <tr
                        key={idx}
                        className={diff !== 0 ? 'bg-yellow-50' : ''}
                      >
                        <td>{item.item_name}</td>
                        <td className="text-right">{item.received_qty}</td>
                        <td>
                          <input
                            type="number"
                            className="input w-24 text-right"
                            min={0}
                            value={item.confirmed_qty}
                            onChange={(e) =>
                              updateConfirmItem(
                                idx,
                                'confirmed_qty',
                                Number(e.target.value),
                              )
                            }
                          />
                        </td>
                        <td
                          className={`text-right font-semibold ${
                            diff !== 0 ? 'text-red-600' : 'text-gray-400'
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                        <td>
                          {diff !== 0 ? (
                            <input
                              type="text"
                              className="input w-full"
                              placeholder="사유 입력"
                              value={item.diff_note}
                              onChange={(e) =>
                                updateConfirmItem(
                                  idx,
                                  'diff_note',
                                  e.target.value,
                                )
                              }
                            />
                          ) : (
                            <span className="text-gray-300">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                className="btn-danger"
                onClick={handleReverse}
                disabled={reverseMutation.isPending}
              >
                {reverseMutation.isPending ? '처리 중...' : '반송 처리'}
              </button>
              <button
                className="btn-primary"
                onClick={() => confirmMutation.mutate()}
                disabled={confirmMutation.isPending}
              >
                {confirmMutation.isPending ? '처리 중...' : '검수 확인'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ---- Detail Modal (read-only) ---- */}
      <Modal
        isOpen={!!detailModal}
        onClose={() => setDetailModal(null)}
        title="입하 상세"
        size="lg"
      >
        {detailModal && (
          <div>
            <div className="mb-4 text-sm text-gray-600 space-y-1">
              <p>
                <span className="font-medium">GR번호:</span>{' '}
                {detailModal.gr_no}
              </p>
              <p>
                <span className="font-medium">PO번호:</span>{' '}
                {detailModal.purchase_order?.po_no || '-'}
              </p>
              <p>
                <span className="font-medium">업체명:</span>{' '}
                {detailModal.purchase_order?.vendor?.name ||
                  detailModal.vendor_name ||
                  '-'}
              </p>
              <p>
                <span className="font-medium">상태:</span>{' '}
                <StatusBadge status={detailModal.status} type="receipt" />
              </p>
              <p>
                <span className="font-medium">입하일:</span>{' '}
                {new Date(detailModal.received_at).toLocaleDateString('ko-KR')}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>품목명</th>
                    <th>입하수량</th>
                    <th>확인수량</th>
                    {detailModal.status === 'DIFF_CONFIRMED' && <th>차이</th>}
                    {detailModal.status === 'DIFF_CONFIRMED' && (
                      <th>차이사유</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {detailModal.items.map((item, idx) => {
                    const diff =
                      (item.confirmed_qty ?? item.received_qty) -
                      item.received_qty;
                    const isDiff =
                      detailModal.status === 'DIFF_CONFIRMED' && diff !== 0;
                    return (
                      <tr
                        key={idx}
                        className={isDiff ? 'bg-yellow-50' : ''}
                      >
                        <td>{item.item_name}</td>
                        <td className="text-right">{item.received_qty}</td>
                        <td className="text-right">
                          {item.confirmed_qty ?? item.received_qty}
                        </td>
                        {detailModal.status === 'DIFF_CONFIRMED' && (
                          <td
                            className={`text-right font-semibold ${
                              diff !== 0 ? 'text-red-600' : ''
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </td>
                        )}
                        {detailModal.status === 'DIFF_CONFIRMED' && (
                          <td>{item.diff_note || '-'}</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {detailModal.note && (
              <div className="mt-4 p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
                <span className="font-medium">비고:</span> {detailModal.note}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ---- Follow-up Resolve Modal ---- */}
      <Modal
        isOpen={!!followUpModal}
        onClose={() => setFollowUpModal(null)}
        title="후속처리"
        size="sm"
      >
        {followUpModal && (
          <div>
            <div className="mb-4 text-sm text-gray-600 space-y-1">
              <p>
                <span className="font-medium">입하번호:</span>{' '}
                {followUpModal.goods_receipt_id}
              </p>
              <p>
                <span className="font-medium">품목:</span>{' '}
                {followUpModal.item_name || followUpModal.item_id}
              </p>
              <p>
                <span className="font-medium">부족수량:</span>{' '}
                <span className="text-red-600 font-semibold">
                  {followUpModal.missing_qty}
                </span>
              </p>
            </div>

            <div className="space-y-2 mb-4">
              <label className="block text-sm font-medium text-gray-700">
                처리 방법
              </label>
              {[
                { value: 'ADDITIONAL_DELIVERY', label: '추가 납품 완료' },
                { value: 'VENDOR_CREDIT', label: '업체 크레딧 처리' },
                { value: 'CANCEL', label: '취소 (부족 수용)' },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className="flex items-center gap-2 text-sm cursor-pointer"
                >
                  <input
                    type="radio"
                    name="fu_resolution"
                    value={opt.value}
                    checked={fuResolution === opt.value}
                    onChange={() => setFuResolution(opt.value)}
                  />
                  {opt.label}
                </label>
              ))}
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                비고
              </label>
              <textarea
                className="input w-full"
                rows={3}
                placeholder="처리 내용을 입력하세요"
                value={fuNote}
                onChange={(e) => setFuNote(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                className="btn-secondary"
                onClick={() => setFollowUpModal(null)}
              >
                취소
              </button>
              <button
                className="btn-primary"
                onClick={() => resolveFollowUp.mutate()}
                disabled={resolveFollowUp.isPending}
              >
                {resolveFollowUp.isPending ? '처리 중...' : '처리 완료'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
