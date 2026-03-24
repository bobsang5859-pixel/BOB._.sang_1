import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable from '../../components/DataTable';
import type { Patient, Department } from '../../types';

interface PatientListTabProps {
  onPatientClick: (patientId: string) => void;
}

const statusTabs = [
  { label: '입원중', value: 'ADMITTED' },
  { label: '퇴원', value: 'DISCHARGED' },
  { label: '전체', value: '' },
];

const insuranceLabels: Record<string, string> = {
  HEALTH: '건강보험',
  HEALTH_REDUCED_SEVERE: '감경(중증)',
  HEALTH_REDUCED_RARE: '감경(희귀)',
  MEDICAL_1: '의료1종',
  MEDICAL_2: '의료2종',
  WORKERS_COMP: '산재',
  AUTO_INS: '자동차보험',
};

const mobilityLabels: Record<string, string> = {
  INDEPENDENT: '자립',
  WHEELCHAIR: '휠체어',
  STRETCHER: '스트레처',
  BEDRIDDEN: '와상',
};

function maskName(name: string): string {
  if (!name) return '';
  return name[0] + '○○';
}

export default function PatientListTab({ onPatientClick }: PatientListTabProps) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ADMITTED');
  const [departmentId, setDepartmentId] = useState('');
  const limit = 20;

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

  // Fetch patients
  const { data, isLoading } = useQuery({
    queryKey: ['patients', { page, limit, search, status: statusFilter, department_id: departmentId }],
    queryFn: () =>
      apiClient
        .get('/api/patients', {
          params: {
            page,
            limit,
            search: search || undefined,
            status: statusFilter || undefined,
            department_id: departmentId || undefined,
          },
        })
        .then((r) => r.data),
  });

  const columns = [
    { key: 'patient_no', label: '환자번호', sortable: true },
    {
      key: 'name',
      label: '이름',
      render: (p: Patient) => maskName(p.name),
    },
    {
      key: 'department',
      label: '부서',
      render: (p: Patient) => p.department?.name || '-',
    },
    {
      key: 'room_no',
      label: '호실',
      render: (p: Patient) => (p.room_no ? `${p.room_no}호` : '-'),
    },
    {
      key: 'insurance_type',
      label: '보험',
      render: (p: Patient) =>
        p.insurance_type ? (
          <span className="text-xs px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded">
            {insuranceLabels[p.insurance_type] || p.insurance_type}
          </span>
        ) : (
          '-'
        ),
    },
    {
      key: 'mobility_type',
      label: '거동',
      render: (p: Patient) =>
        p.mobility_type ? (
          <span className="text-xs">{mobilityLabels[p.mobility_type] || p.mobility_type}</span>
        ) : (
          '-'
        ),
    },
    {
      key: 'infection',
      label: '감염',
      render: (p: any) =>
        p.infection_strain ? (
          <span className="text-red-500 text-xs font-medium" title={p.infection_strain}>
            &#9888; {p.infection_strain}
          </span>
        ) : (
          <span className="text-gray-400 text-xs">-</span>
        ),
    },
    {
      key: 'disease_code',
      label: 'V코드',
      render: (p: any) =>
        p.disease_code?.code ? (
          <span className="text-xs font-mono">{p.disease_code.code}</span>
        ) : (
          '-'
        ),
    },
  ];

  return (
    <div>
      {/* Status Tabs */}
      <div className="flex gap-1 mb-4 border-b border-gray-200">
        {statusTabs.map((tab) => (
          <button
            key={tab.value}
            onClick={() => {
              setStatusFilter(tab.value);
              setPage(1);
            }}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              statusFilter === tab.value
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="card mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <select
            className="input max-w-xs"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">전체 부서</option>
            {flatDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="환자번호 또는 이름 검색..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="input max-w-sm"
          />
        </div>
      </div>

      {/* Table */}
      <div className="card">
        <DataTable
          columns={columns}
          data={data?.items || []}
          total={data?.total || 0}
          page={page}
          limit={limit}
          onPageChange={setPage}
          loading={isLoading}
          onRowClick={(p: Patient) => onPatientClick(p.id)}
          emptyMessage="환자가 없습니다."
        />
      </div>
    </div>
  );
}
