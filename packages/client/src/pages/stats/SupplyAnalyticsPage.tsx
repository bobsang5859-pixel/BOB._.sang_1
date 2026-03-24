import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

function defaultFrom() {
  const d = new Date();
  d.setMonth(d.getMonth() - 5);
  return d.toISOString().slice(0, 10);
}

export default function SupplyAnalyticsPage() {
  const [from, setFrom] = useState(defaultFrom());
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading } = useQuery({
    queryKey: ['supply-analytics', from, to],
    queryFn: () =>
      apiClient.get('/api/stats/supply-analytics', { params: { from, to } }).then((r) => r.data),
  });

  const funnel = data?.funnel;
  const leadTimes: any[] = data?.leadTimes ?? [];
  const approvalRate = data?.approvalRate ?? 0;

  const avgLeadTime =
    leadTimes.length > 0
      ? (leadTimes.reduce((s: number, l: any) => s + Number(l.avg_days), 0) / leadTimes.length).toFixed(1)
      : '-';

  const completionRate = funnel
    ? funnel.requestCount > 0
      ? ((funnel.stockOutCount / funnel.requestCount) * 100).toFixed(1)
      : '0'
    : '-';

  const funnelData = funnel
    ? [
        { stage: '신청', count: funnel.requestCount },
        { stage: '승인', count: funnel.approvedCount },
        { stage: '발주', count: funnel.poCount },
        { stage: '입하', count: funnel.receiptCount },
        { stage: '불출', count: funnel.stockOutCount },
      ]
    : [];

  const kpis = [
    { label: '신청건수', value: funnel?.requestCount ?? '-' },
    { label: '승인율', value: `${(approvalRate * 100).toFixed(1)}%` },
    { label: '평균 리드타임', value: `${avgLeadTime}일` },
    { label: '불출완료율', value: `${completionRate}%` },
  ];

  const leadColumns: Column[] = [
    { key: 'item_name', label: '품목' },
    { key: 'avg_days', label: '평균(일)', render: (r: any) => Number(r.avg_days).toFixed(1) },
    { key: 'min_days', label: '최소(일)' },
    { key: 'max_days', label: '최대(일)' },
  ];

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">공급분석</h2>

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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="card text-center">
            <p className="text-sm text-gray-500">{kpi.label}</p>
            <p className="text-2xl font-bold mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Funnel Chart */}
      <div className="card mb-6">
        <h3 className="text-sm font-semibold mb-3">공급 퍼널</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={funnelData}>
            <XAxis dataKey="stage" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="count" name="건수" fill="#3B82F6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Lead Time Table */}
      <div className="card">
        <h3 className="text-sm font-semibold mb-3">품목별 리드타임</h3>
        <DataTable columns={leadColumns} data={leadTimes} loading={isLoading} />
      </div>
    </div>
  );
}
