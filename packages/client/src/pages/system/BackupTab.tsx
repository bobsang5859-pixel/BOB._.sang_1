import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import { useToast } from '../../components/Toast';

interface BackupRecord {
  id: string;
  filename: string;
  size?: number;
  created_at: string;
  status?: string;
  note?: string;
}

export default function BackupTab() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();

  const [restoreOpen, setRestoreOpen] = useState(false);
  const [selectedBackupId, setSelectedBackupId] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);

  /* ── Queries ── */
  const { data: backups = [], isLoading } = useQuery<BackupRecord[]>({
    queryKey: ['system-backups'],
    queryFn: () => apiClient.get('/api/system/backups').then((r) => r.data),
  });

  /* ── Mutations ── */
  const triggerBackup = useMutation({
    mutationFn: () => apiClient.post('/api/system/backup').then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-backups'] });
      toast.success('백업이 완료되었습니다.');
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '백업 실패'),
  });

  const restoreBackup = useMutation({
    mutationFn: (backupId: string) =>
      apiClient.post('/api/system/restore', { backup_id: backupId }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-backups'] });
      toast.success('복원이 완료되었습니다.');
      resetRestore();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '복원 실패'),
  });

  const resetRestore = () => {
    setSelectedBackupId('');
    setConfirmText('');
    setConfirmStep(false);
  };

  const handleRestore = () => {
    if (!confirmStep) {
      setConfirmStep(true);
      return;
    }
    restoreBackup.mutate(selectedBackupId);
  };

  const canRestore = selectedBackupId && confirmText === '복원합니다';

  /* ── Table Columns ── */
  const columns: Column<BackupRecord>[] = [
    {
      key: 'created_at',
      label: '일시',
      render: (b) => b.created_at ? new Date(b.created_at).toLocaleString('ko-KR') : '-',
    },
    { key: 'filename', label: '파일명', render: (b) => <span className="font-mono text-sm">{b.filename}</span> },
    {
      key: 'size',
      label: '크기',
      render: (b) => b.size ? `${(b.size / 1024 / 1024).toFixed(1)} MB` : '-',
    },
    {
      key: 'note',
      label: '비고',
      render: (b) => {
        const statusText = b.status === 'COMPLETED' ? '완료' : b.status || '';
        return (
          <span>
            {statusText && (
              <span className={b.status === 'COMPLETED' ? 'badge-green' : 'badge-yellow'}>
                {statusText}
              </span>
            )}
            {b.note && <span className="ml-2 text-sm text-gray-500">{b.note}</span>}
          </span>
        );
      },
    },
  ];

  return (
    <div>
      <ToastContainer />

      {/* Backup Section */}
      <div className="card mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">백업 관리</h2>
          <button
            className="btn-primary"
            onClick={() => triggerBackup.mutate()}
            disabled={triggerBackup.isPending}
          >
            {triggerBackup.isPending ? '백업 중...' : '수동 백업 실행'}
          </button>
        </div>

        <DataTable
          columns={columns}
          data={backups}
          loading={isLoading}
          emptyMessage="백업 이력이 없습니다."
        />
      </div>

      {/* Restore Section */}
      <div className="border border-red-200 rounded-lg bg-red-50/30">
        <button
          className="w-full flex items-center justify-between px-6 py-4 text-left"
          onClick={() => setRestoreOpen(!restoreOpen)}
        >
          <div className="flex items-center gap-2">
            <span className="text-red-600 font-semibold">복원</span>
            <span className="text-sm text-red-400">-- 주의: 데이터가 덮어쓰기됩니다 --</span>
          </div>
          <span className="text-gray-400">{restoreOpen ? '▲' : '▼'}</span>
        </button>

        {restoreOpen && (
          <div className="px-6 pb-6 space-y-4">
            <div className="p-3 bg-red-100 border border-red-300 rounded-lg text-sm text-red-700">
              복원 시 현재 데이터가 선택한 백업 시점으로 대체됩니다.
              이 작업은 되돌릴 수 없습니다.
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">복원할 백업 선택</label>
              <select
                className="input w-full"
                value={selectedBackupId}
                onChange={(e) => { setSelectedBackupId(e.target.value); setConfirmStep(false); setConfirmText(''); }}
              >
                <option value="">선택하세요</option>
                {backups
                  .filter((b) => b.status === 'COMPLETED' || !b.status)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.filename} ({b.created_at ? new Date(b.created_at).toLocaleString('ko-KR') : '-'})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                확인을 위해 <strong className="text-red-600">"복원합니다"</strong>를 정확히 입력하세요
              </label>
              <input
                className="input w-full"
                placeholder="복원합니다"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
            </div>

            {confirmStep && (
              <div className="p-3 bg-yellow-50 border border-yellow-300 rounded-lg text-sm text-yellow-800">
                정말로 복원하시겠습니까? "복원 실행" 버튼을 다시 클릭하면 복원이 시작됩니다.
              </div>
            )}

            <div className="flex justify-end">
              <button
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
                disabled={!canRestore || restoreBackup.isPending}
                onClick={handleRestore}
              >
                {restoreBackup.isPending
                  ? '복원 중...'
                  : confirmStep
                    ? '복원 실행 (최종 확인)'
                    : '복원 실행'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
