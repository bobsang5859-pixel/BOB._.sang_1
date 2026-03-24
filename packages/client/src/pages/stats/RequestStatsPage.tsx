import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

export default function RequestStatsPage() {
  const [from, setFrom] = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() - 5);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading } = useQuery({
    queryKey: ['request-stats', from, to],
    queryFn: () =>
      apiClient.get('/api/stats/request-stats', { params: { from, to } }).then((r) => r.data),
  });

  const byType: any[] = data?.byType ?? [];
  const byDept: any[] = data?.byDept ?? [];
  const topRejectReasons: any[] = data?.topRejectReasons ?? [];

  const deptApprovalData = byDept.map((d: any) => ({
    department_name: d.department_name,
    approval_rate: d.total > 0 ? Math.round((d.approved / d.total) * 100) : 0,
    total: d.total,
    approved: d.approved,
    rejected: d.rejected,
  }));

  const rejectColumns: Column[] = [
    { key: 'rank', label: '순위', render: (_: any, ) => '' },
    { key: 'reason', label: '반려 사유' },
    { key: 'count', label: '건수' },
  ];

  const rankedReasons = topRejectReasons.slice(0, 5).map((r: any, i: number) => ({
    ...r,
    rank: i + 1,
  }));

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">신청통계</h2>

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

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">유형별 신청건수</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={byType}>
              <XAxis dataKey="request_type" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="_count" name="건수" fill="#3B82F6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h3 className="text-sm font-semibold mb-3">부서별 승인율</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={deptApprovalData}>
              <XAxis dataKey="department_name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
              <Tooltip formatter={(v: number) => `${v}%`} />
              <Legend />
              <Bar dataKey="approval_rate" name="승인율" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Reject Reasons Table */}
      <div className="card">
        <h3 className="text-sm font-semibold mb-3">반려 사유 TOP 5</h3>
        <DataTable
          columns={[
            { key: 'rank', label: '순위' },
            { key: 'reason', label: '반려 사유' },
            { key: 'count', label: '건수' },
          ]}
          data={rankedReasons}
          loading={isLoading}
        />
      </div>
    </div>
  );
}
