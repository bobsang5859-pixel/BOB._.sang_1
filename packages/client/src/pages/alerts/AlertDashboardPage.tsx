import React, { useState } from 'react';
import {
  useDepletionAlerts,
  useReorderRecommendations,
  useUsageAnomalies,
  useDecideReorder,
  useResolveAnomaly,
  useAlertDashboard,
} from '../../hooks/useAlerts';
import AlertCard from '../../components/AlertCard';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';

export default function AlertDashboardPage() {
  const [tab, setTab] = useState<'depletion' | 'reorder' | 'anomaly'>('depletion');
  const [resolveId, setResolveId] = useState<string | null>(null);
  const [resolveNote, setResolveNote] = useState('');

  const { data: dashboard } = useAlertDashboard();
  const { data: depletionAlerts, isLoading: depLoading } = useDepletionAlerts({ is_active: true });
  const { data: reorderRecs, isLoading: recLoading } = useReorderRecommendations({ status: 'PENDING' });
  const { data: anomalies, isLoading: anomLoading } = useUsageAnomalies({ resolved: false });

  const decideReorder = useDecideReorder();
  const resolveAnomaly = useResolveAnomaly();
  const { toast } = useToast();

  const handleReorderDecision = async (id: string, status: 'ACCEPTED' | 'REJECTED') => {
    try {
      await decideReorder.mutateAsync({ id, status });
      toast.success(status === 'ACCEPTED' ? '발주 추천이 승인되었습니다.' : '발주 추천이 반려되었습니다.');
    } catch (err: any) {
      toast.error(err.response?.data?.error || '처리 실패');
    }
  };

  const handleResolve = async () => {
    if (!resolveId) return;
    try {
      await resolveAnomaly.mutateAsync({ id: resolveId, note: resolveNote });
      toast.success('이상 사용이 해소되었습니다.');
      setResolveId(null);
      setResolveNote('');
    } catch (err: any) {
      toast.error(err.response?.data?.error || '처리 실패');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">알림 대시보드</h1>
        <p className="page-subtitle">소진 예측, 발주 추천, 이상 사용 감지</p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <AlertCard
          title="소진 임박"
          count={dashboard?.depletion_critical ?? 0}
          description="3일 이내 소진 예상"
          color="red"
          onClick={() => setTab('depletion')}
        />
        <AlertCard
          title="발주 추천"
          count={dashboard?.reorder_pending ?? 0}
          description="검토 대기 중"
          color="yellow"
          onClick={() => setTab('reorder')}
        />
        <AlertCard
          title="이상 사용"
          count={dashboard?.anomaly_unresolved ?? 0}
          description="미해소 이상 감지"
          color="blue"
          onClick={() => setTab('anomaly')}
        />
      </div>

      {/* Tab buttons */}
      <div className="flex gap-2 mb-4">
        {[
          { key: 'depletion', label: '소진 예측' },
          { key: 'reorder', label: '발주 추천' },
          { key: 'anomaly', label: '이상 사용' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as any)}
            className={`px-4 py-2 text-sm rounded-md font-medium ${
              tab === t.key ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Depletion Tab */}
      {tab === 'depletion' && (
        <div className="card">
          <h3 className="font-semibold mb-3">소진 임박 품목</h3>
          {depLoading ? (
            <p className="text-gray-400">로딩 중...</p>
          ) : !depletionAlerts?.length ? (
            <p className="text-gray-400">소진 임박 품목이 없습니다.</p>
          ) : (
            <div className="space-y-3">
              {depletionAlerts.map((alert: any) => (
                <div key={alert.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <span className="font-medium">{alert.item?.name || alert.item_id}</span>
                    <span className="text-sm text-gray-500 ml-2">현재고: {alert.current_qty}개</span>
                  </div>
                  <div className="text-right">
                    <span className={`text-lg font-bold ${alert.days_remaining <= 3 ? 'text-red-600' : alert.days_remaining <= 7 ? 'text-yellow-600' : 'text-gray-700'}`}>
                      {alert.days_remaining}일
                    </span>
                    <div className="text-xs text-gray-500">일평균 {Number(alert.daily_usage_avg).toFixed(1)}개</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Reorder Tab */}
      {tab === 'reorder' && (
        <div className="card">
          <h3 className="font-semibold mb-3">발주 추천</h3>
          {recLoading ? (
            <p className="text-gray-400">로딩 중...</p>
          ) : !reorderRecs?.length ? (
            <p className="text-gray-400">대기 중인 발주 추천이 없습니다.</p>
          ) : (
            <div className="space-y-3">
              {reorderRecs.map((rec: any) => (
                <div key={rec.id} className="p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="font-medium">{rec.item?.name || rec.item_id}</span>
                      <StatusBadge status={rec.urgency} className="ml-2" />
                    </div>
                    <span className="text-lg font-bold">{rec.recommended_qty}개</span>
                  </div>
                  <p className="text-sm text-gray-600 mb-3">{rec.reason}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500">
                      예상 비용: {Number(rec.estimated_cost).toLocaleString()}원
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleReorderDecision(rec.id, 'REJECTED')}
                        className="btn-secondary text-xs py-1"
                        disabled={decideReorder.isPending}
                      >
                        무시
                      </button>
                      <button
                        onClick={() => handleReorderDecision(rec.id, 'ACCEPTED')}
                        className="btn-primary text-xs py-1"
                        disabled={decideReorder.isPending}
                      >
                        발주 생성
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Anomaly Tab */}
      {tab === 'anomaly' && (
        <div className="card">
          <h3 className="font-semibold mb-3">이상 사용 감지</h3>
          {anomLoading ? (
            <p className="text-gray-400">로딩 중...</p>
          ) : !anomalies?.length ? (
            <p className="text-gray-400">미해소 이상 사용이 없습니다.</p>
          ) : (
            <div className="space-y-3">
              {anomalies.map((anomaly: any) => (
                <div key={anomaly.id} className="p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <StatusBadge status={anomaly.anomaly_type} className="mr-2" />
                      <StatusBadge status={anomaly.severity} />
                    </div>
                    <button
                      onClick={() => setResolveId(anomaly.id)}
                      className="btn-secondary text-xs py-1"
                    >
                      해소
                    </button>
                  </div>
                  <p className="text-sm text-gray-700">{anomaly.description}</p>
                  <div className="text-xs text-gray-500 mt-1">
                    예상: {Number(anomaly.expected_usage).toFixed(1)} / 실제: {Number(anomaly.actual_usage).toFixed(1)} ({Number(anomaly.deviation_pct).toFixed(0)}%)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Resolve Modal */}
      <Modal isOpen={!!resolveId} onClose={() => setResolveId(null)} title="이상 사용 해소">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">해소 사유</label>
            <textarea
              className="input"
              rows={3}
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              placeholder="해소 사유를 입력하세요"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setResolveId(null)}>취소</button>
            <button className="btn-primary" onClick={handleResolve} disabled={resolveAnomaly.isPending}>
              {resolveAnomaly.isPending ? '처리 중...' : '해소'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
