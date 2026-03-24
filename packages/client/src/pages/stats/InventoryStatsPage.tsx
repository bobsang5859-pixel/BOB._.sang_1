import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

export default function InventoryStatsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['inventory-stats'],
    queryFn: () => apiClient.get('/api/stats/inventory-stats').then((r) => r.data),
  });

  const { data: lowStockAlerts, isLoading: lowStockLoading } = useQuery({
    queryKey: ['depletion-alerts-low'],
    queryFn: () =>
      apiClient.get('/api/alerts/depletion', { params: { threshold: 7 } }).then((r) => r.data),
  });

  const totalItems = data?.totalItems ?? 0;
  const totalValue = data?.totalValue ?? 0;
  const lowStockCount = data?.lowStockCount ?? 0;
  const byCategory: any[] = data?.byCategory ?? [];
  const lotsByVendor: any[] = data?.lotsByVendor ?? [];

  const kpis = [
    { label: '총 품목수', value: totalItems.toLocaleString(), color: 'text-blue-600' },
    { label: '총 재고액', value: `${Number(totalValue).toLocaleString()}원`, color: 'text-green-600' },
    { label: '부족 품목', value: lowStockCount.toLocaleString(), color: 'text-red-600' },
    { label: '과잉 품목', value: '0', color: 'text-yellow-600' },
  ];

  const categoryData = byCategory.map((c: any) => ({
    name: c.category,
    value: Number(c.value ?? 0),
  }));

  const lowStockColumns: Column[] = [
    { key: 'item_name', label: '품목', render: (r: any) => r.item?.name ?? r.item_name ?? '-' },
    { key: 'current_qty', label: '현재고', render: (r: any) => Number(r.current_qty ?? 0).toLocaleString() },
    { key: 'days_remaining', label: '남은일', render: (r: any) => <span className="text-red-600 font-bold">{r.days_remaining ?? '-'}일</span> },
    {
      key: 'predicted_depletion_date',
      label: '소진예상일',
      render: (r: any) => r.predicted_depletion_date ? new Date(r.predicted_depletion_date).toLocaleDateString('ko-KR') : '-',
    },
  ];

  const lotColumns: Column[] = [
    { key: 'vendor_name', label: '거래처' },
    { key: 'lot_count', label: '로트수' },
    { key: 'total_qty', label: '총수량', render: (r: any) => Number(r.total_qty ?? 0).toLocaleString() },
    { key: 'total_value', label: '총금액', render: (r: any) => `${Number(r.total_value ?? 0).toLocaleString()}원` },
  ];

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">재고통계</h2>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="card text-center">
            <p className="text-sm text-gray-500">{kpi.label}</p>
            <p className={`text-2xl font-bold mt-1 ${kpi.color}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Category PieChart */}
      <div className="card mb-6">
        <h3 className="text-sm font-semibold mb-3">카테고리별 재고</h3>
        {categoryData.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                {categoryData.map((_: any, i: number) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => `${v.toLocaleString()}원`} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-gray-400 py-8 text-center">데이터가 없습니다.</p>
        )}
      </div>

      {/* Low Stock Table */}
      <div className="card mb-6">
        <h3 className="text-sm font-semibold mb-3">부족 재고 (7일 이내 소진 예상)</h3>
        <DataTable columns={lowStockColumns} data={lowStockAlerts ?? []} loading={lowStockLoading} />
      </div>

      {/* FIFO Lot Table */}
      <div className="card">
        <h3 className="text-sm font-semibold mb-3">거래처별 FIFO 로트 현황</h3>
        <DataTable columns={lotColumns} data={lotsByVendor} loading={isLoading} />
      </div>
    </div>
  );
}
