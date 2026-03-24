import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

export default function StockoutStatsPage() {
  const [from, setFrom] = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() - 5);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading } = useQuery({
    queryKey: ['stockout-stats', from, to],
    queryFn: () =>
      apiClient.get('/api/stats/stockout-stats', { params: { from, to } }).then((r) => r.data),
  });

  const monthly: any[] = data?.monthly ?? [];
  const byDept: any[] = data?.byDept ?? [];
  const confirmRate = data?.confirmRate ?? 0;
  const totalSO = data?.totalSO ?? 0;
  const confirmedSO = data?.confirmedSO ?? 0;

  const deptPieData = byDept.map((d: any) => ({
    name: d.department_name,
    value: Number(d.total_qty ?? 0),
  }));

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">불출통계</h2>

      {/* Filters */}
      <div className="card mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-sm text-gray-500 mb-1">시작일</label>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="block text-sm text-gray-500 mb-1">종료일</label>
          <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {/* Confirm Rate Card */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="card text-center">
          <p className="text-sm text-gray-500">총 불출건수</p>
          <p className="text-2xl font-bold mt-1 text-blue-600">{totalSO}</p>
        </div>
        <div className="card text-center">
          <p className="text-sm text-gray-500">확인완료</p>
          <p className="text-2xl font-bold mt-1 text-green-600">{confirmedSO}</p>
        </div>
        <div className="card text-center">
          <p className="text-sm text-gray-500">확인율</p>
          <p className="text-2xl font-bold mt-1 text-purple-600">
            {(confirmRate * 100).toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">월별 불출금액</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={monthly}>
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => `${v.toLocaleString()}원`} />
              <Legend />
              <Bar dataKey="total_amount" name="금액" fill="#3B82F6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">부서별 불출수량</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={deptPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                {deptPieData.map((_: any, i: number) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
