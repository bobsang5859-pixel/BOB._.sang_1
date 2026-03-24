import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import { useToast } from '../../components/Toast';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

function getMonthRange(offset: number) {
  const d = new Date();
  d.setMonth(d.getMonth() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function CostPage() {
  const { toast, ToastContainer } = useToast();
  const [fromMonth, setFromMonth] = useState(getMonthRange(5));
  const [toMonth, setToMonth] = useState(getMonthRange(0));
  const [departmentId, setDepartmentId] = useState('');

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['cost-stats', fromMonth, toMonth, departmentId],
    queryFn: () =>
      apiClient
        .get('/api/stats/cost/statistics', {
          params: { year_month: toMonth, department_id: departmentId || undefined },
        })
        .then((r) => r.data),
  });

  const materializeMutation = useMutation({
    mutationFn: (yearMonth: string) =>
      apiClient.post('/api/stats/cost/materialize', { year_month: yearMonth }),
    onSuccess: () => toast.success('마감 처리가 완료되었습니다.'),
    onError: () => toast.error('마감 처리에 실패했습니다.'),
  });

  const rows = data?.rows ?? data ?? [];
  const monthlyData = Array.isArray(rows)
    ? Object.values(
        rows.reduce((acc: Record<string, any>, r: any) => {
          const key = r.year_month;
          if (!acc[key]) acc[key] = { year_month: key, amount: 0 };
          acc[key].amount += Number(r.issued_amount ?? 0);
          return acc;
        }, {})
      )
    : [];

  const deptData = Array.isArray(rows)
    ? Object.values(
        rows.reduce((acc: Record<string, any>, r: any) => {
          const key = r.department ?? '미지정';
          if (!acc[key]) acc[key] = { name: key, value: 0 };
          acc[key].value += Number(r.issued_amount ?? 0);
          return acc;
        }, {})
      )
    : [];

  const columns: Column[] = [
    { key: 'year_month', label: '년월' },
    { key: 'department', label: '부서' },
    { key: 'item', label: '품목' },
    { key: 'issued_qty', label: '불출수량', render: (r: any) => Number(r.issued_qty ?? 0).toLocaleString() },
    { key: 'issued_amount', label: '불출금액', render: (r: any) => `${Number(r.issued_amount ?? 0).toLocaleString()}원` },
    { key: 'avg_unit_price', label: '평균단가', render: (r: any) => `${Number(r.avg_unit_price ?? 0).toLocaleString()}원` },
  ];

  const handleCsvDownload = () => {
    if (!rows.length) return;
    const header = columns.map((c) => c.label).join(',');
    const body = rows
      .map((r: any) => columns.map((c) => r[c.key] ?? '').join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + '\n' + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cost_stats_${toMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <ToastContainer />
      <h2 className="text-lg font-semibold mb-4">비용통계</h2>

      {/* Filters */}
      <div className="card mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-sm text-gray-500 mb-1">시작월</label>
          <input type="month" className="input" value={fromMonth} onChange={(e) => setFromMonth(e.target.value)} />
        </div>
        <div>
          <label className="block text-sm text-gray-500 mb-1">종료월</label>
          <input type="month" className="input" value={toMonth} onChange={(e) => setToMonth(e.target.value)} />
        </div>
        <div>
          <label className="block text-sm text-gray-500 mb-1">부서</label>
          <select className="input" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">전체</option>
            {(departments ?? []).map((d: any) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <button
          className="btn-primary"
          onClick={() => materializeMutation.mutate(toMonth)}
          disabled={materializeMutation.isPending}
        >
          마감
        </button>
        <button className="btn-secondary" onClick={handleCsvDownload}>CSV 다운로드</button>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">월별 비용</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={monthlyData}>
              <XAxis dataKey="year_month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => `${v.toLocaleString()}원`} />
              <Legend />
              <Bar dataKey="amount" name="금액" fill="#3B82F6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">부서별 비율</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={deptData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                {deptData.map((_: any, i: number) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => `${v.toLocaleString()}원`} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table */}
      <div className="card">
        <DataTable columns={columns} data={rows} loading={isLoading} />
      </div>
    </div>
  );
}
