import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

export default function POStatsPage() {
  const [from, setFrom] = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() - 5);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading } = useQuery({
    queryKey: ['po-stats', from, to],
    queryFn: () =>
      apiClient.get('/api/purchase-orders', { params: { page: 1, limit: 100 } }).then((r) => r.data),
  });

  const poList: any[] = data?.data ?? data ?? [];

  // Group by month
  const monthlyData = Object.values(
    poList.reduce((acc: Record<string, any>, po: any) => {
      const month = (po.created_at ?? po.date ?? '').slice(0, 7);
      if (!month) return acc;
      if (!acc[month]) acc[month] = { month, total_amount: 0 };
      acc[month].total_amount += Number(po.total_amount ?? 0);
      return acc;
    }, {})
  );

  // Group by vendor
  const vendorData = Object.values(
    poList.reduce((acc: Record<string, any>, po: any) => {
      const vendor = po.vendor?.name ?? po.vendor_name ?? '미지정';
      if (!acc[vendor]) acc[vendor] = { name: vendor, value: 0 };
      acc[vendor].value += Number(po.total_amount ?? 0);
      return acc;
    }, {})
  );

  // Status counts
  const statusCounts = poList.reduce(
    (acc: Record<string, number>, po: any) => {
      const s = po.status ?? 'UNKNOWN';
      acc[s] = (acc[s] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const statusCards = [
    { label: 'DRAFT', count: statusCounts['DRAFT'] ?? 0, color: 'text-gray-600' },
    { label: 'SENT', count: statusCounts['SENT'] ?? 0, color: 'text-blue-600' },
    { label: 'CLOSED', count: statusCounts['CLOSED'] ?? 0, color: 'text-green-600' },
  ];

  const columns: Column[] = [
    { key: 'po_no', label: '발주번호' },
    { key: 'vendor', label: '거래처', render: (r: any) => r.vendor?.name ?? r.vendor_name ?? '-' },
    { key: 'items', label: '품목수', render: (r: any) => r.items?.length ?? r.item_count ?? '-' },
    { key: 'total_amount', label: '총액', render: (r: any) => `${Number(r.total_amount ?? 0).toLocaleString()}원` },
    { key: 'status', label: '상태' },
    { key: 'date', label: '일자', render: (r: any) => (r.created_at ?? r.date ?? '').slice(0, 10) },
  ];

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">발주통계</h2>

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

      {/* Status Cards */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {statusCards.map((s) => (
          <div key={s.label} className="card text-center">
            <p className="text-sm text-gray-500">{s.label}</p>
            <p className={`text-2xl font-bold mt-1 ${s.color}`}>{s.count}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">월별 발주금액</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={monthlyData}>
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => `${v.toLocaleString()}원`} />
              <Legend />
              <Bar dataKey="total_amount" name="발주금액" fill="#3B82F6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">거래처별 비율</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={vendorData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                {vendorData.map((_: any, i: number) => (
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
        <DataTable columns={columns} data={poList} loading={isLoading} />
      </div>
    </div>
  );
}
