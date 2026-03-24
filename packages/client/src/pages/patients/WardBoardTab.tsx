import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import type { Department, Patient } from '../../types';

interface WardBoardTabProps {
  onPatientClick: (patientId: string) => void;
}

interface WardRoom {
  room_no: string;
  bed_count: number;
  department_id: string;
}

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

const mobilityColors: Record<string, string> = {
  INDEPENDENT: 'bg-green-100 text-green-700',
  WHEELCHAIR: 'bg-yellow-100 text-yellow-700',
  STRETCHER: 'bg-orange-100 text-orange-700',
  BEDRIDDEN: 'bg-red-100 text-red-700',
};

function maskName(name: string): string {
  if (!name) return '';
  return name[0] + '○○';
}

export default function WardBoardTab({ onPatientClick }: WardBoardTabProps) {
  const [departmentId, setDepartmentId] = useState<string>('');

  // Fetch departments
  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
  });

  // Filter nursing departments (children of NURSING parent)
  const nursingDepartments = useMemo(() => {
    if (!departments) return [];
    const nursing = departments.find(
      (d: Department) => d.code === 'NURSING' || d.name === '간호부',
    );
    if (nursing?.children && nursing.children.length > 0) {
      return nursing.children.filter((c: Department) => c.is_active);
    }
    // Fallback: return all departments
    return departments.filter((d: Department) => d.is_active);
  }, [departments]);

  // Fetch admitted patients
  const { data: patientsData, isLoading: patientsLoading } = useQuery({
    queryKey: ['ward-patients', departmentId],
    queryFn: () =>
      apiClient
        .get('/api/patients', {
          params: {
            department_id: departmentId || undefined,
            status: 'ADMITTED',
            limit: 200,
          },
        })
        .then((r) => r.data),
    enabled: !!departmentId,
  });

  // Fetch ward rooms
  const { data: wardRooms } = useQuery({
    queryKey: ['ward-rooms', departmentId],
    queryFn: () =>
      apiClient
        .get('/api/patients/ward-rooms', {
          params: { department_id: departmentId || undefined },
        })
        .then((r) => r.data),
    enabled: !!departmentId,
  });

  const patients: Patient[] = patientsData?.items || patientsData || [];
  const rooms: WardRoom[] = wardRooms || [];

  // Group patients by room_no
  const roomMap = useMemo(() => {
    const map: Record<string, Patient[]> = {};
    for (const p of patients) {
      const room = p.room_no || '미배정';
      if (!map[room]) map[room] = [];
      map[room].push(p);
    }
    return map;
  }, [patients]);

  // Build room grid: combine ward rooms with patient data
  const roomGrid = useMemo(() => {
    const allRoomNos = new Set<string>();
    rooms.forEach((r) => allRoomNos.add(r.room_no));
    Object.keys(roomMap).forEach((rn) => allRoomNos.add(rn));

    return Array.from(allRoomNos)
      .sort()
      .map((roomNo) => {
        const wardRoom = rooms.find((r) => r.room_no === roomNo);
        const bedCount = wardRoom?.bed_count || roomMap[roomNo]?.length || 4;
        const patientsInRoom = roomMap[roomNo] || [];
        return { roomNo, bedCount, patients: patientsInRoom };
      });
  }, [rooms, roomMap]);

  // Summary stats
  const totalRooms = roomGrid.length;
  const totalAdmitted = patients.length;
  const totalEmpty = roomGrid.reduce((sum, r) => {
    const empty = r.bedCount - r.patients.length;
    return sum + Math.max(0, empty);
  }, 0);

  return (
    <div>
      {/* Department Selector */}
      <div className="card mb-4">
        <div className="flex items-center gap-4">
          <label className="text-sm font-medium text-gray-700">부서 선택</label>
          <select
            className="input max-w-xs"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">부서를 선택하세요</option>
            {nursingDepartments.map((d: Department) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!departmentId && (
        <div className="card text-center py-12 text-gray-400">
          부서를 선택하면 병실현황이 표시됩니다.
        </div>
      )}

      {departmentId && patientsLoading && (
        <div className="card text-center py-12 text-gray-400">로딩 중...</div>
      )}

      {departmentId && !patientsLoading && (
        <>
          {/* Summary Bar */}
          <div className="card mb-4">
            <div className="flex items-center gap-6 text-sm">
              <span className="font-medium text-gray-700">
                총 <span className="text-blue-600 font-bold">{totalRooms}</span>실
              </span>
              <span className="font-medium text-gray-700">
                입원 <span className="text-green-600 font-bold">{totalAdmitted}</span>명
              </span>
              <span className="font-medium text-gray-700">
                공실 <span className="text-orange-600 font-bold">{totalEmpty}</span>개
              </span>
            </div>
          </div>

          {/* Room Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {roomGrid.map((room) => (
              <div key={room.roomNo} className="card p-0 overflow-hidden">
                {/* Room Header */}
                <div className="bg-gray-50 px-3 py-2 border-b border-gray-200">
                  <span className="font-semibold text-sm text-gray-800">
                    {room.roomNo}호실
                  </span>
                  <span className="ml-2 text-xs text-gray-500">
                    ({room.patients.length}/{room.bedCount})
                  </span>
                </div>

                {/* Bed Cells */}
                <div className="grid grid-cols-2 gap-px bg-gray-200">
                  {Array.from({ length: room.bedCount }).map((_, bedIdx) => {
                    const patient = room.patients[bedIdx];
                    if (patient) {
                      return (
                        <div
                          key={patient.id}
                          onClick={() => onPatientClick(patient.id)}
                          className="bg-white p-2 cursor-pointer hover:bg-blue-50 transition-colors min-h-[72px]"
                        >
                          <div className="flex items-center gap-1 mb-1">
                            <span className="text-sm font-medium text-gray-900 truncate">
                              {maskName(patient.name)}
                            </span>
                            {(patient as any).infection_strain && (
                              <span className="text-red-500 text-xs" title={(patient as any).infection_strain}>
                                &#9888;
                              </span>
                            )}
                          </div>
                          {patient.insurance_type && (
                            <span className="inline-block text-xs px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded mb-1">
                              {insuranceLabels[patient.insurance_type] || patient.insurance_type}
                            </span>
                          )}
                          {patient.mobility_type && (
                            <span
                              className={`inline-block text-xs px-1.5 py-0.5 rounded ml-1 ${
                                mobilityColors[patient.mobility_type] || 'bg-gray-100 text-gray-600'
                              }`}
                            >
                              {mobilityLabels[patient.mobility_type] || patient.mobility_type}
                            </span>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div
                        key={`empty-${bedIdx}`}
                        className="bg-gray-50 p-2 min-h-[72px] flex items-center justify-center"
                      >
                        <span className="text-xs text-gray-400">(공실)</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {roomGrid.length === 0 && (
            <div className="card text-center py-12 text-gray-400">
              해당 부서에 등록된 병실이 없습니다.
            </div>
          )}
        </>
      )}
    </div>
  );
}
