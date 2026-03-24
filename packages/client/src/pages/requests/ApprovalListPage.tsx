import React, { useState, useMemo, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { usePendingApprovals, useDecideApproval } from '../../hooks/useRequests';
import { apiClient } from '../../api/client';
import DataTable from '../../components/DataTable';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import type { WardRequest, WardRequestItem, RequestType } from '../../types';

// ─── Constants ───────────────────────────────────────────────────────────────

const typeLabels: Record<string, string> = {
  CONSUMABLE_REGULAR: '정기소모품',
  CONSUMABLE_MEDICAL: '의료소모품',
  DIAPER: '기저귀',
  NIGHT_SNACK: '야간간식',
  ADHOC: '비정기',
  EQUIPMENT: '비품',
};

const BATCH_DISABLED_TYPES: RequestType[] = ['ADHOC', 'EQUIPMENT'];

// ─── Helper: diff_pct color ──────────────────────────────────────────────────

function diffPctColor(pct: number | null | undefined): string {
  if (pct == null) return 'text-gray-500';
  if (pct <= 0) return 'text-green-600';
  if (pct <= 30) return 'text-yellow-600';
  return 'text-red-600';
}

function formatDate(iso?: string): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

// ─── Types (local) ───────────────────────────────────────────────────────────

interface ApprovedItem {
  item_id: string | null | undefined;
  custom_name: string | null | undefined;
  requested_qty: number;
  approved_qty: number;
}

interface UsageTrendPoint {
  month: string;
  usage: number;
}

type AdhocAction = 'DIRECT_ISSUE' | 'CREATE_PO';

// ─── Main Component ──────────────────────────────────────────────────────────

export default function ApprovalListPage() {
  const [page, setPage] = useState(1);
  const limit = 20;

  const { data, isLoading, error } = usePendingApprovals({ page, limit });
  const decideMutation = useDecideApproval();
  const { toast, ToastContainer } = useToast();

  // ── Selection state ──
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchProcessing, setBatchProcessing] = useState(false);

  // ── Detail modal state ──
  const [modalOpen, setModalOpen] = useState(false);
  const [detailRequest, setDetailRequest] = useState<WardRequest | null>(null);
  const [approvedItems, setApprovedItems] = useState<ApprovedItem[]>([]);
  const [reason, setReason] = useState('');
  const [adhocAction, setAdhocAction] = useState<AdhocAction>('DIRECT_ISSUE');
  const [decisionError, setDecisionError] = useState('');
  const [deciding, setDeciding] = useState(false);

  // ── Usage trend state ──
  const [trendItemId, setTrendItemId] = useState<string | null>(null);
  const [trendData, setTrendData] = useState<UsageTrendPoint[] | null>(null);
  const [trendBaseline, setTrendBaseline] = useState<number | null>(null);
  const [trendRequestQty, setTrendRequestQty] = useState<number | null>(null);
  const [trendLoading, setTrendLoading] = useState(false);

  const items: WardRequest[] = data?.items || [];

  // ── Selectable rows (exclude ADHOC & EQUIPMENT) ──
  const selectableIds = useMemo(
    () => items.filter((r) => !BATCH_DISABLED_TYPES.includes(r.request_type)).map((r) => r.id),
    [items],
  );

  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.has(id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableIds));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ── Batch approve / reject ──
  const handleBatch = async (action: 'APPROVE' | 'REJECT') => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBatchProcessing(true);
    let success = 0;
    let fail = 0;
    for (const id of ids) {
      try {
        const req = items.find((r) => r.id === id);
        const batchItems = req?.items.map((it) => ({
          item_id: it.item_id ?? null,
          custom_name: it.custom_name ?? null,
          requested_qty: it.requested_qty,
          approved_qty: action === 'APPROVE' ? it.requested_qty : 0,
        }));
        await decideMutation.mutateAsync({
          id,
          data: { action, items: batchItems },
        });
        success++;
      } catch {
        fail++;
      }
    }
    setBatchProcessing(false);
    setSelectedIds(new Set());
    if (fail === 0) {
      toast.success(`${success}건 ${action === 'APPROVE' ? '승인' : '반려'} 완료`);
    } else {
      toast.error(`${success}건 성공, ${fail}건 실패`);
    }
  };

  // ── Open detail modal ──
  const openDetail = (request: WardRequest) => {
    setDetailRequest(request);
    setApprovedItems(
      request.items.map((it) => ({
        item_id: it.item_id ?? null,
        custom_name: it.custom_name ?? null,
        requested_qty: it.requested_qty,
        approved_qty: it.requested_qty,
      })),
    );
    setReason('');
    setAdhocAction('DIRECT_ISSUE');
    setDecisionError('');
    setTrendItemId(null);
    setTrendData(null);
    setModalOpen(true);
  };

  // ── Decide in modal ──
  const handleDecide = async (action: 'APPROVE' | 'ADJUST' | 'REJECT') => {
    if (!detailRequest) return;
    if (action === 'REJECT' && !reason.trim()) {
      setDecisionError('반려 시 사유를 입력해주세요.');
      return;
    }
    setDecisionError('');
    setDeciding(true);
    try {
      const payload: Record<string, any> = {
        action,
        reason: reason.trim() || undefined,
        items: approvedItems,
      };
      if (detailRequest.request_type === 'ADHOC') {
        payload.adhoc_action = adhocAction;
      }
      await decideMutation.mutateAsync({ id: detailRequest.id, data: payload });
      setModalOpen(false);
      setDetailRequest(null);
      toast.success('승인 처리가 완료되었습니다.');
    } catch (err: any) {
      setDecisionError(err.response?.data?.error || '처리에 실패했습니다.');
    } finally {
      setDeciding(false);
    }
  };

  // Determine action from qty comparison
  const computedAction = useMemo<'APPROVE' | 'ADJUST'>(() => {
    if (!detailRequest) return 'APPROVE';
    const allMatch = approvedItems.every((it) => it.approved_qty === it.requested_qty);
    return allMatch ? 'APPROVE' : 'ADJUST';
  }, [approvedItems, detailRequest]);

  // ── Usage trend fetch ──
  const fetchTrend = useCallback(
    async (itemId: string, departmentId: string, baseline?: number, requestedQty?: number) => {
      if (trendItemId === itemId) {
        // collapse
        setTrendItemId(null);
        setTrendData(null);
        return;
      }
      setTrendItemId(itemId);
      setTrendLoading(true);
      setTrendBaseline(baseline ?? null);
      setTrendRequestQty(requestedQty ?? null);
      try {
        const res = await apiClient.get('/api/stats/usage-trend', {
          params: { item_id: itemId, department_id: departmentId, months: 3 },
        });
        setTrendData(res.data?.data ?? res.data ?? []);
      } catch {
        setTrendData([]);
      } finally {
        setTrendLoading(false);
      }
    },
    [trendItemId],
  );

  // ── Update approved qty helper ──
  const setApprovedQty = (index: number, qty: number) => {
    setApprovedItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], approved_qty: Math.max(0, qty) };
      return next;
    });
  };

  // ── Table columns (with checkbox) ──
  const columns = [
    {
      key: '_select',
      label: (
        <input
          type="checkbox"
          checked={allSelected}
          onChange={toggleSelectAll}
          className="rounded border-gray-300"
        />
      ) as any,
      render: (r: WardRequest) => {
        const disabled = BATCH_DISABLED_TYPES.includes(r.request_type);
        return (
          <div
            className="relative"
            onClick={(e) => e.stopPropagation()}
            title={disabled ? '개별 승인 필요' : undefined}
          >
            <input
              type="checkbox"
              disabled={disabled}
              checked={selectedIds.has(r.id)}
              onChange={() => toggleSelect(r.id)}
              className={`rounded border-gray-300 ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            />
          </div>
        );
      },
    },
    {
      key: 'request_no',
      label: '신청번호',
      sortable: true,
    },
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
      render: (r: WardRequest) => {
        const label = typeLabels[r.request_type] || r.request_type;
        return (
          <span className="flex items-center gap-1">
            {label}
            {r.is_emergency && (
              <span className="badge-red text-xs px-1.5 py-0.5 rounded font-semibold">긴급</span>
            )}
          </span>
        );
      },
    },
    {
      key: 'items_count',
      label: '품목수',
      render: (r: WardRequest) => r.items?.length ?? 0,
    },
    {
      key: 'submitted_at',
      label: '제출일',
      render: (r: WardRequest) => formatDate(r.submitted_at),
    },
  ];

  // ── Render ──
  return (
    <div>
      <ToastContainer />

      <div className="page-header">
        <h1 className="page-title">승인 대기</h1>
        <p className="page-subtitle">제출된 신청서 승인 처리</p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          데이터를 불러오는 중 오류가 발생했습니다.
        </div>
      )}

      <div className="card">
        <DataTable
          columns={columns}
          data={items}
          total={data?.total || 0}
          page={page}
          limit={limit}
          onPageChange={setPage}
          loading={isLoading}
          emptyMessage="승인 대기 중인 신청이 없습니다."
          onRowClick={openDetail}
        />
      </div>

      {/* ── Batch selection banner ── */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg px-6 py-3 flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">
            선택: {selectedIds.size}건
          </span>
          <div className="flex gap-2">
            <button
              className="btn-primary text-sm"
              disabled={batchProcessing}
              onClick={() => handleBatch('APPROVE')}
            >
              {batchProcessing ? '처리 중...' : '일괄 전량승인'}
            </button>
            <button
              className="btn-danger text-sm"
              disabled={batchProcessing}
              onClick={() => handleBatch('REJECT')}
            >
              {batchProcessing ? '처리 중...' : '일괄 반려'}
            </button>
          </div>
        </div>
      )}

      {/* ── Detail Modal ── */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`신청 상세 — ${detailRequest?.request_no ?? ''}`}
        size="lg"
      >
        {detailRequest && (
          <div className="space-y-6">
            {/* Section A: Request Info */}
            <section>
              <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                신청 정보
              </h4>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                <div>
                  <span className="text-gray-500">신청번호</span>
                  <p className="font-medium">{detailRequest.request_no}</p>
                </div>
                <div>
                  <span className="text-gray-500">부서</span>
                  <p className="font-medium">
                    {detailRequest.department?.name || detailRequest.department_id}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">신청자</span>
                  <p className="font-medium">
                    {detailRequest.requester?.display_name || detailRequest.requester_id}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">유형</span>
                  <p className="font-medium flex items-center gap-2">
                    {typeLabels[detailRequest.request_type] || detailRequest.request_type}
                    {detailRequest.is_emergency && (
                      <span className="badge-red text-xs px-1.5 py-0.5 rounded font-bold">
                        긴급
                      </span>
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">제출일</span>
                  <p className="font-medium">{formatDate(detailRequest.submitted_at)}</p>
                </div>
                <div>
                  <span className="text-gray-500">상태</span>
                  <p>
                    <StatusBadge status={detailRequest.status} type="request" />
                  </p>
                </div>
              </div>
              {detailRequest.note && (
                <div className="mt-3 p-3 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
                  <span className="font-medium text-gray-500">비고: </span>
                  {detailRequest.note}
                </div>
              )}
            </section>

            {/* Section B: Item Table */}
            <section>
              <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                품목 목록
              </h4>
              <div className="overflow-x-auto">
                <table className="tbl text-sm">
                  <thead>
                    <tr>
                      <th className="text-left">품목명</th>
                      <th className="text-right">기준선</th>
                      <th className="text-right">신청수량</th>
                      <th className="text-right">승인수량</th>
                      <th className="text-right">차이%</th>
                      <th className="text-left">비고</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailRequest.items.map((it, idx) => {
                      const isCustom = !it.item_id;
                      const itemAny = it as any;
                      return (
                        <React.Fragment key={it.id}>
                          <tr
                            className={`${it.item_id ? 'cursor-pointer hover:bg-blue-50' : ''} ${trendItemId === it.item_id ? 'bg-blue-50' : ''}`}
                            onClick={() => {
                              if (it.item_id) {
                                fetchTrend(
                                  it.item_id,
                                  detailRequest.department_id,
                                  it.baseline_qty ?? undefined,
                                  it.requested_qty,
                                );
                              }
                            }}
                          >
                            <td className="text-left">
                              <div className="flex items-center gap-1">
                                {isCustom && <span title="직접입력 품목">&#x1F4DD;</span>}
                                <span>{isCustom ? it.custom_name : (itemAny.item?.name ?? it.item_id)}</span>
                              </div>
                              {isCustom && itemAny.custom_spec && (
                                <div className="text-xs text-gray-400">{itemAny.custom_spec}</div>
                              )}
                              {isCustom && itemAny.custom_link && (
                                <a
                                  href={itemAny.custom_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-blue-500 underline"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {itemAny.custom_link}
                                </a>
                              )}
                            </td>
                            <td className="text-right">{it.baseline_qty ?? '-'}</td>
                            <td className="text-right">{it.requested_qty}</td>
                            <td className="text-right" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="number"
                                min={0}
                                value={approvedItems[idx]?.approved_qty ?? 0}
                                onChange={(e) =>
                                  setApprovedQty(idx, parseInt(e.target.value, 10) || 0)
                                }
                                className="input w-20 text-right text-sm py-1 px-2"
                              />
                            </td>
                            <td className={`text-right font-medium ${diffPctColor(it.diff_pct)}`}>
                              {it.diff_pct != null ? `${it.diff_pct > 0 ? '+' : ''}${it.diff_pct}%` : '-'}
                            </td>
                            <td className="text-left text-gray-500">{it.note || '-'}</td>
                          </tr>

                          {/* Usage Trend Chart (expanded under the clicked row) */}
                          {trendItemId === it.item_id && (
                            <tr>
                              <td colSpan={6} className="p-4 bg-gray-50">
                                <h5 className="text-xs font-semibold text-gray-500 mb-2">
                                  최근 3개월 사용 추이
                                </h5>
                                {trendLoading ? (
                                  <div className="h-40 flex items-center justify-center text-gray-400 text-sm">
                                    로딩 중...
                                  </div>
                                ) : trendData && trendData.length > 0 ? (
                                  <ResponsiveContainer width="100%" height={200}>
                                    <BarChart
                                      data={
                                        trendRequestQty != null
                                          ? [
                                              ...trendData.map((d) => ({
                                                ...d,
                                                request: null,
                                              })),
                                              {
                                                month: '신청',
                                                usage: 0,
                                                request: trendRequestQty,
                                              },
                                            ]
                                          : trendData
                                      }
                                    >
                                      <CartesianGrid strokeDasharray="3 3" />
                                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                                      <YAxis tick={{ fontSize: 12 }} />
                                      <Tooltip />
                                      <Legend />
                                      <Bar dataKey="usage" name="사용량" fill="#6366f1" />
                                      {trendRequestQty != null && (
                                        <Bar dataKey="request" name="신청수량" fill="#f97316" />
                                      )}
                                      {trendBaseline != null && (
                                        <ReferenceLine
                                          y={trendBaseline}
                                          stroke="#ef4444"
                                          strokeDasharray="6 3"
                                          label={{ value: '기준선', position: 'right', fontSize: 11 }}
                                        />
                                      )}
                                    </BarChart>
                                  </ResponsiveContainer>
                                ) : (
                                  <div className="h-40 flex items-center justify-center text-gray-400 text-sm">
                                    데이터가 없습니다.
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section C: ADHOC Action */}
            {detailRequest.request_type === 'ADHOC' && (
              <section>
                <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                  비정기 처리 방법
                </h4>
                <div className="space-y-3">
                  <label className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50">
                    <input
                      type="radio"
                      name="adhoc_action"
                      checked={adhocAction === 'DIRECT_ISSUE'}
                      onChange={() => setAdhocAction('DIRECT_ISSUE')}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-medium">재고에서 직접 불출</p>
                      <p className="text-xs text-gray-500">
                        현재 창고 재고를 확인하여 해당 부서에 바로 불출합니다.
                      </p>
                    </div>
                  </label>
                  <label className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50">
                    <input
                      type="radio"
                      name="adhoc_action"
                      checked={adhocAction === 'CREATE_PO'}
                      onChange={() => setAdhocAction('CREATE_PO')}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-medium">업체에 발주</p>
                      <p className="text-xs text-gray-500">
                        재고가 부족하거나 특수 품목인 경우, 업체 발주서를 생성합니다.
                      </p>
                    </div>
                  </label>
                </div>
              </section>
            )}

            {/* Section D: Equipment Info */}
            {detailRequest.request_type === 'EQUIPMENT' && (
              <section>
                <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                  비품 정보
                </h4>
                <div className="space-y-2 text-sm">
                  {(detailRequest as any).equipment_request_type && (
                    <div>
                      <span className="text-gray-500">비품 요청 유형: </span>
                      <span className="font-medium">
                        {(detailRequest as any).equipment_request_type}
                      </span>
                    </div>
                  )}
                  {(detailRequest as any).attachment_urls?.length > 0 && (
                    <div>
                      <span className="text-gray-500 block mb-1">첨부파일:</span>
                      <ul className="space-y-1">
                        {((detailRequest as any).attachment_urls as string[]).map(
                          (url: string, i: number) => (
                            <li key={i}>
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 underline text-sm"
                              >
                                첨부파일 {i + 1}
                              </a>
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}
                  {(detailRequest as any).equipment_unit_ids?.length > 0 && (
                    <div>
                      <span className="text-gray-500 block mb-1">비품 관리번호:</span>
                      <div className="flex flex-wrap gap-1">
                        {((detailRequest as any).equipment_unit_ids as string[]).map(
                          (uid: string, i: number) => (
                            <span key={i} className="badge-gray text-xs px-2 py-0.5 rounded">
                              {uid}
                            </span>
                          ),
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Section F: Decision */}
            <section className="border-t border-gray-200 pt-4">
              <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                승인 결정
              </h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    사유 {computedAction === 'APPROVE' ? '(선택)' : ''}
                  </label>
                  <textarea
                    className="input w-full"
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="사유를 입력하세요"
                  />
                </div>

                {decisionError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                    {decisionError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    className="btn-secondary"
                    onClick={() => setModalOpen(false)}
                    disabled={deciding}
                  >
                    취소
                  </button>
                  <button
                    className="btn-danger"
                    onClick={() => handleDecide('REJECT')}
                    disabled={deciding}
                  >
                    {deciding ? '처리 중...' : '반려'}
                  </button>
                  {computedAction === 'ADJUST' ? (
                    <button
                      className="btn-primary"
                      onClick={() => handleDecide('ADJUST')}
                      disabled={deciding}
                    >
                      {deciding ? '처리 중...' : '조정승인'}
                    </button>
                  ) : (
                    <button
                      className="btn-primary"
                      onClick={() => handleDecide('APPROVE')}
                      disabled={deciding}
                    >
                      {deciding ? '처리 중...' : '전량승인'}
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </Modal>
    </div>
  );
}
