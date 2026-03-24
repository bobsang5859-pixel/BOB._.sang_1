import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

export default function DemandForecastPage() {
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);

  const { data: alerts, isLoading } = useQuery({
    queryKey: ['depletion-alerts'],
    queryFn: () =>
      apiClient.get('/api/alerts/depletion', { params: { threshold: 30 } }).then((r) => r.data),
  });

  const { data: trendData } = useQuery({
    queryKey: ['usage-trend', selectedItemId],
    queryFn: () =>
      apiClient
        .get('/api/stats/usage-trend', { params: { item_id: selectedItemId, months: 3 } })
        .then((r) => r.data),
    enabled: !!selectedItemId,
  });

  const rows: any[] = alerts ?? [];

  const getDaysColor = (days: number) => {
    if (days <= 7) return 'text-red-600 font-bold';
    if (days <= 14) return 'text-yellow-600 font-semibold';
    return 'text-green-600';
  };

  const columns: Column[] = [
    { key: 'item_name', label: '품목', render: (r: any) => r.item?.name ?? r.item_name ?? '-' },
    { key: 'current_qty', label: '현재고', render: (r: any) => Number(r.current_qty ?? 0).toLocaleString() },
    { key: 'daily_usage_avg', label: '일평균 사용량', render: (r: any) => Number(r.daily_usage_avg ?? 0).toFixed(1) },
    {
      key: 'predicted_depletion_date',
      label: '소진예상일',
      render: (r: any) => r.predicted_depletion_date ? new Date(r.predicted_depletion_date).toLocaleDateString('ko-KR') : '-',
    },
    {
      key: 'days_remaining',
      label: '남은일',
      render: (r: any) => (
        <span className={getDaysColor(Number(r.days_remaining ?? 999))}>
          {r.days_remaining != null ? `${r.days_remaining}일` : '-'}
        </span>
      ),
    },
  ];

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">수요예측</h2>

      {/* Depletion Alerts Table */}
      <div className="card mb-6">
        <h3 className="text-sm font-semibold mb-3">소진 예측 목록</h3>
        <DataTable
          columns={columns}
          data={rows}
          loading={isLoading}
          onRowClick={(r: any) => setSelectedItemId(r.item?.id ?? r.item_id)}
        />
      </div>

      {/* Usage Trend Chart */}
      {selectedItemId && (
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">사용량 추이 (최근 3개월)</h3>
          {trendData && Array.isArray(trendData) && trendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trendData}>
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="usage" name="사용량" stroke="#3B82F6" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-gray-400 py-8 text-center">데이터가 없습니다.</p>
          )}
        </div>
      )}
    </div>
  );
}
