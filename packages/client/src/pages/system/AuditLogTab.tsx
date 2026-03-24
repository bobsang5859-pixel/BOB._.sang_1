import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import type { AuditLog } from '../../types';

const ACTION_OPTIONS = ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT'];

/* ── JSON Diff View ── */
function JsonDiffView({ before, after }: { before: any; after: any }) {
  if (!before && !after) {
    return <p className="text-sm text-gray-400">변경 데이터가 없습니다.</p>;
  }

  const allKeys = Array.from(new Set([
    ...Object.keys(before || {}),
    ...Object.keys(after || {}),
  ])).sort();

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="text-left py-2 px-3 text-gray-500 font-medium w-1/4">필드</th>
            <th className="text-left py-2 px-3 text-gray-500 font-medium w-3/8">변경 전</th>
            <th className="text-left py-2 px-3 text-gray-500 font-medium w-3/8">변경 후</th>
          </tr>
        </thead>
        <tbody>
          {allKeys.map((key) => {
            const bVal = before?.[key];
            const aVal = after?.[key];
            const bStr = bVal !== undefined ? JSON.stringify(bVal) : '';
            const aStr = aVal !== undefined ? JSON.stringify(aVal) : '';
            const changed = bStr !== aStr;
            return (
              <tr
                key={key}
                className={`border-b border-gray-100 ${changed ? 'bg-yellow-50' : ''}`}
              >
                <td className="py-1.5 px-3 font-mono text-xs text-gray-600">{key}</td>
                <td className="py-1.5 px-3 font-mono text-xs">
                  {bVal !== undefined ? (
                    <span className={changed ? 'text-red-600 line-through' : 'text-gray-700'}>
                      {bStr}
                    </span>
                  ) : (
                    <span className="text-gray-300">-</span>
                  )}
                </td>
                <td className="py-1.5 px-3 font-mono text-xs">
                  {aVal !== undefined ? (
                    <span className={changed ? 'text-green-700 font-medium' : 'text-gray-700'}>
                      {aStr}
                    </span>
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
  );
}

export default function AuditLogTab() {
  const { toast, ToastContainer } = useToast();

  const [page, setPage] = useState(1);
  const limit = 20;

  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [actorId, setActorId] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');

  // Detail modal
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  /* ── Queries ── */
  const { data: auditData, isLoading } = useQuery({
    queryKey: ['audit', fromDate, toDate, actorId, entityType, action, page],
    queryFn: () =>
      apiClient
        .get('/api/audit', {
          params: {
            from: fromDate || undefined,
            to: toDate || undefined,
            actor_user_id: actorId || undefined,
            entity_type: entityType || undefined,
            action: action || undefined,
            page,
            limit,
          },
        })
        .then((r) => r.data),
  });

  const logs: AuditLog[] = auditData?.items ?? auditData ?? [];
  const total: number = auditData?.total ?? logs.length;

  const { data: userDirectory = [] } = useQuery<{ id: string; display_name: string; username: string }[]>({
    queryKey: ['users-directory'],
    queryFn: () => apiClient.get('/api/users/directory').then((r) => r.data),
  });

  const userMap = new Map(userDirectory.map((u) => [u.id, u.display_name || u.username]));

  /* ── Columns ── */
  const columns: Column<AuditLog>[] = [
    {
      key: 'occurred_at',
      label: '시각',
      render: (log) => new Date(log.occurred_at).toLocaleString('ko-KR'),
    },
    {
      key: 'actor_user_id',
      label: '사용자',
      render: (log) =>
        log.actor_user_id ? (userMap.get(log.actor_user_id) ?? log.actor_user_id) : '-',
    },
    { key: 'action', label: '액션' },
    { key: 'entity_type', label: '엔티티' },
    { key: 'entity_id', label: '대상ID' },
    { key: 'ip', label: 'IP', render: (log) => log.ip || '-' },
  ];

  const handleReset = () => {
    setFromDate('');
    setToDate('');
    setActorId('');
    setEntityType('');
    setAction('');
    setPage(1);
  };

  return (
    <div>
      <ToastContainer />

      {/* Filters */}
      <div className="card mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">시작일</label>
            <input
              type="date"
              className="input w-40"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">종료일</label>
            <input
              type="date"
              className="input w-40"
              value={toDate}
              onChange={(e) => { setToDate(e.target.value); setPage(1); }}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">사용자</label>
            <select
              className="input w-44"
              value={actorId}
              onChange={(e) => { setActorId(e.target.value); setPage(1); }}
            >
              <option value="">전체</option>
              {userDirectory.map((u) => (
                <option key={u.id} value={u.id}>{u.display_name || u.username}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">엔티티 타입</label>
            <input
              className="input w-36"
              placeholder="예: User"
              value={entityType}
              onChange={(e) => { setEntityType(e.target.value); setPage(1); }}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">액션</label>
            <select
              className="input w-32"
              value={action}
              onChange={(e) => { setAction(e.target.value); setPage(1); }}
            >
              <option value="">전체</option>
              {ACTION_OPTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <button className="btn-secondary text-sm" onClick={handleReset}>초기화</button>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={logs}
        loading={isLoading}
        total={total}
        page={page}
        limit={limit}
        onPageChange={setPage}
        onRowClick={setSelectedLog}
        emptyMessage="감사로그가 없습니다."
      />

      {/* Detail Modal */}
      <Modal
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title="감사로그 상세"
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-4">
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-gray-500">시각</dt>
                <dd>{new Date(selectedLog.occurred_at).toLocaleString('ko-KR')}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">사용자</dt>
                <dd>
                  {selectedLog.actor_user_id
                    ? (userMap.get(selectedLog.actor_user_id) ?? selectedLog.actor_user_id)
                    : '-'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">IP</dt>
                <dd className="font-mono">{selectedLog.ip || '-'}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">액션</dt>
                <dd>{selectedLog.action}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">엔티티</dt>
                <dd>{selectedLog.entity_type}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">대상 ID</dt>
                <dd className="font-mono text-xs">{selectedLog.entity_id}</dd>
              </div>
            </dl>

            <div>
              <h4 className="text-sm font-semibold text-gray-700 mb-2">변경 내역</h4>
              <JsonDiffView before={selectedLog.before_json} after={selectedLog.after_json} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
