import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { Department } from '../../types';

interface StatRow {
  month: string;
  event_type: string;
  count: number;
}

interface StatsResponse {
  stats: StatRow[];
  currentCount: number;
}

const monthOptions = [
  { label: '3개월', value: 3 },
  { label: '6개월', value: 6 },
  { label: '12개월', value: 12 },
];

export default function PatientStatsTab() {
  const [departmentId, setDepartmentId] = useState('');
  const [months, setMonths] = useState(6);

  // Fetch departments
  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
  });

  const flatDepartments = useMemo(() => {
    if (!departments) return [];
    const flat: Department[] = [];
    const flatten = (list: Department[]) => {
      for (const d of list) {
        flat.push(d);
        if (d.children) flatten(d.children);
      }
    };
    flatten(departments);
    return flat.filter((d) => d.is_active);
  }, [departments]);

  // Fetch stats
  const { data: statsData, isLoading } = useQuery<StatsResponse>({
    queryKey: ['patient-stats', departmentId, months],
    queryFn: () =>
      apiClient
        .get('/api/patients/stats', {
          params: {
            department_id: departmentId || undefined,
            months,
          },
        })
        .then((r) => r.data),
  });

  // Transform stats for Recharts stacked bar
  const chartData = useMemo(() => {
    if (!statsData?.stats) return [];
    const monthMap: Record<string, { month: string; ADMISSION: number; DISCHARGE: number }> = {};
    for (const row of statsData.stats) {
      if (!monthMap[row.month]) {
        monthMap[row.month] = { month: row.month, ADMISSION: 0, DISCHARGE: 0 };
      }
      if (row.event_type === 'ADMISSION') {
        monthMap[row.month].ADMISSION = row.count;
      } else if (row.event_type === 'DISCHARGE') {
        monthMap[row.month].DISCHARGE = row.count;
      }
    }
    return Object.values(monthMap).sort((a, b) => a.month.localeCompare(b.month));
  }, [statsData]);

  return (
    <div>
      {/* Filters */}
      <div className="card mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <select
            className="input max-w-xs"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">전체 부서</option>
            {flatDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <div className="flex gap-1">
            {monthOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setMonths(opt.value)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  months === opt.value
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Current Count */}
      <div className="card mb-4">
        <div className="text-sm text-gray-600">
          현재 입원{' '}
          <span className="text-2xl font-bold text-blue-600">
            {statsData?.currentCount ?? '-'}
          </span>
          명
        </div>
      </div>

      {/* Chart */}
      <div className="card">
        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-gray-400">로딩 중...</div>
        ) : chartData.length === 0 ? (
          <div className="flex items-center justify-center py-20 text-gray-400">
            통계 데이터가 없습니다.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="ADMISSION"
                name="입원"
                stackId="a"
                fill="#22c55e"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="DISCHARGE"
                name="퇴원"
                stackId="a"
                fill="#ef4444"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
