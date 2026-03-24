import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import { useToast } from '../../components/Toast';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

export default function IncinerationPage() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [activeTab, setActiveTab] = useState<'register' | 'list'>('register');

  // Register form state
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formDeptId, setFormDeptId] = useState('');
  const [formWeight, setFormWeight] = useState('');
  const [formNote, setFormNote] = useState('');

  // List filter state
  const [from, setFrom] = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() - 5);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
  });

  const { data: records, isLoading: recordsLoading } = useQuery({
    queryKey: ['incineration-list', from, to],
    queryFn: () =>
      apiClient.get('/api/incineration', { params: { from, to } }).then((r) => r.data),
    enabled: activeTab === 'list',
  });

  const { data: trendData } = useQuery({
    queryKey: ['incineration-trend'],
    queryFn: () => apiClient.get('/api/incineration/trend').then((r) => r.data),
    enabled: activeTab === 'list',
  });

  const createMutation = useMutation({
    mutationFn: (payload: { date: string; department_id: string; weight_kg: number; note: string }) =>
      apiClient.post('/api/incineration', payload),
    onSuccess: () => {
      toast.success('소각 기록이 등록되었습니다.');
      setFormWeight('');
      setFormNote('');
      queryClient.invalidateQueries({ queryKey: ['incineration-list'] });
      queryClient.invalidateQueries({ queryKey: ['incineration-trend'] });
    },
    onError: () => toast.error('등록에 실패했습니다.'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDeptId || !formWeight) return;
    createMutation.mutate({
      date: formDate,
      department_id: formDeptId,
      weight_kg: Number(formWeight),
      note: formNote,
    });
  };

  const recordList: any[] = records?.data ?? records ?? [];
  const trendList: any[] = trendData ?? [];

  const columns: Column[] = [
    { key: 'date', label: '일자', render: (r: any) => (r.date ?? r.created_at ?? '').slice(0, 10) },
    { key: 'department', label: '부서', render: (r: any) => r.department?.name ?? r.department_name ?? '-' },
    { key: 'weight_kg', label: '중량(kg)', render: (r: any) => `${Number(r.weight_kg ?? 0).toLocaleString()} kg` },
    { key: 'note', label: '비고' },
  ];

  const tabClass = (tab: string) =>
    `px-4 py-2 text-sm font-medium rounded-t-lg ${
      activeTab === tab
        ? 'bg-white border border-b-0 border-gray-200 text-blue-700'
        : 'bg-gray-100 text-gray-500 hover:text-gray-700'
    }`;

  return (
    <div>
      <ToastContainer />
      <h2 className="text-lg font-semibold mb-4">소각기록</h2>

      {/* Tabs */}
      <div className="flex gap-1 mb-0">
        <button className={tabClass('register')} onClick={() => setActiveTab('register')}>
          기록등록
        </button>
        <button className={tabClass('list')} onClick={() => setActiveTab('list')}>
          기록조회
        </button>
      </div>

      {/* Tab 1: Register */}
      {activeTab === 'register' && (
        <div className="card rounded-tl-none">
          <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-sm text-gray-500 mb-1">일자</label>
              <input type="date" className="input" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm text-gray-500 mb-1">부서</label>
              <select className="input" value={formDeptId} onChange={(e) => setFormDeptId(e.target.value)}>
                <option value="">선택</option>
                {(departments ?? []).map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-500 mb-1">중량 (kg)</label>
              <input
                type="number"
                className="input"
                value={formWeight}
                onChange={(e) => setFormWeight(e.target.value)}
                placeholder="0.0"
                step="0.1"
                min="0"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm text-gray-500 mb-1">비고</label>
              <input
                type="text"
                className="input w-full"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                placeholder="메모"
              />
            </div>
            <button type="submit" className="btn-primary" disabled={createMutation.isPending}>
              등록
            </button>
          </form>
        </div>
      )}

      {/* Tab 2: List */}
      {activeTab === 'list' && (
        <div className="card rounded-tl-none">
          {/* Date Filters */}
          <div className="flex flex-wrap items-end gap-4 mb-6">
            <div>
              <label className="block text-sm text-gray-500 mb-1">시작일</label>
              <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm text-gray-500 mb-1">종료일</label>
              <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>

          {/* Trend Chart */}
          {trendList.length > 0 && (
            <div className="mb-6">
              <h3 className="text-sm font-semibold mb-3">월별 소각 추이</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={trendList}>
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v: number) => `${v.toLocaleString()} kg`} />
                  <Legend />
                  <Line type="monotone" dataKey="total_weight" name="총중량(kg)" stroke="#EF4444" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Records Table */}
          <DataTable columns={columns} data={recordList} loading={recordsLoading} />
        </div>
      )}
    </div>
  );
}
