import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';

export default function DashboardPage() {
  const navigate = useNavigate();

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => apiClient.get('/api/stats/dashboard').then((r) => r.data),
  });

  const { data: alerts } = useQuery({
    queryKey: ['alerts-summary'],
    queryFn: () => apiClient.get('/api/alerts/summary').then((r) => r.data),
  });

  const { data: usageTrend } = useQuery({
    queryKey: ['usage-trend'],
    queryFn: () => apiClient.get('/api/stats/usage-trend').then((r) => r.data),
  });

  if (statsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  const statCards = [
    { label: '품목수', value: stats?.total_items ?? '-', color: 'text-gray-900' },
    { label: '입원환자', value: stats?.admitted_patients ?? '-', color: 'text-gray-900' },
    { label: '승인대기', value: stats?.pending_approvals ?? '-', color: 'text-yellow-600' },
    { label: '발주진행', value: stats?.active_pos ?? '-', color: 'text-blue-600' },
    { label: '재고부족', value: stats?.low_stock_count ?? '-', color: 'text-red-600' },
    { label: '금일불출', value: stats?.today_stock_outs ?? '-', color: 'text-green-600' },
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">대시보드</h1>
        <p className="page-subtitle">병원 소모품 관리 현황</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
        {statCards.map((s) => (
          <div key={s.label} className="card text-center">
            <div className="text-sm text-gray-500">{s.label}</div>
            <div className={`text-2xl font-bold mt-1 ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Alert Summary Cards */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold mb-3">알림 요약</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            className="card cursor-pointer hover:shadow-md transition-shadow border-l-4 border-red-500"
            onClick={() => navigate('/alerts')}
          >
            <div className="text-sm text-gray-500">소진 예측 알림</div>
            <div className="text-2xl font-bold text-red-600 mt-1">
              {alerts?.depletion_critical ?? 0}건
            </div>
            <div className="text-xs text-gray-400 mt-1">3일 이내 소진 예상 품목</div>
          </div>
          <div
            className="card cursor-pointer hover:shadow-md transition-shadow border-l-4 border-yellow-500"
            onClick={() => navigate('/alerts')}
          >
            <div className="text-sm text-gray-500">발주 추천</div>
            <div className="text-2xl font-bold text-yellow-600 mt-1">
              {alerts?.reorder_pending ?? 0}건
            </div>
            <div className="text-xs text-gray-400 mt-1">검토 대기 중인 발주 추천</div>
          </div>
          <div
            className="card cursor-pointer hover:shadow-md transition-shadow border-l-4 border-blue-500"
            onClick={() => navigate('/alerts')}
          >
            <div className="text-sm text-gray-500">이상 사용 감지</div>
            <div className="text-2xl font-bold text-blue-600 mt-1">
              {alerts?.anomaly_unresolved ?? 0}건
            </div>
            <div className="text-xs text-gray-400 mt-1">미해소 이상 사용 감지</div>
          </div>
        </div>
      </div>

      {/* Usage Trend Chart */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">최근 사용량 추이</h2>
        {usageTrend && usageTrend.length > 0 ? (
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={usageTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="usage" name="사용량" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="issued" name="불출량" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-gray-400 py-8 text-center">사용량 데이터가 없습니다.</p>
        )}
      </div>
    </div>
  );
}
