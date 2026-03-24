import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import Modal from './Modal';
import { useToast } from './Toast';

// ── Types ──

interface PatientDetailModalProps {
  patientId: string | null;
  onClose: () => void;
}

interface DiseaseCode {
  id: string;
  code: string;
  name: string;
  registered_at: string;
  expires_at: string;
  is_active: boolean;
  note?: string;
  disease_code?: { code: string; name: string };
}

interface PatientEvent {
  id: string;
  event_type: string;
  event_date: string;
  room_no?: string;
  bed_no?: string;
  department_id?: string;
  memo?: string;
  created_by?: string;
  creator?: { display_name: string };
}

interface Treatment {
  id: string;
  treatment_type?: { name: string };
  start_date: string;
  end_date?: string;
  note?: string;
}

interface PatientDetail {
  id: string;
  patient_no: string;
  chart_no?: string;
  name: string;
  gender: string;
  department_id: string;
  department?: { id: string; name: string };
  room_no?: string;
  bed_no?: string;
  status: string;
  insurance_type?: string;
  mobility_type?: string;
  patient_group: string;
  infection_strain?: string;
  specializations?: string[];
  diaper_state?: string;
  diaper_price?: number;
  diaper_start_date?: string;
  diaper_end_date?: string;
  guardian_name?: string;
  billing_sms_phone?: string;
  events: PatientEvent[];
  treatments: Treatment[];
  disease_codes: DiseaseCode[];
}

// ── Label Maps ──

const INSURANCE_LABELS: Record<string, { label: string; color: string }> = {
  HEALTH: { label: '건강보험', color: 'bg-blue-100 text-blue-700' },
  HEALTH_REDUCED_SEVERE: { label: '감경(중증)', color: 'bg-purple-100 text-purple-700' },
  HEALTH_REDUCED_RARE: { label: '감경(희귀)', color: 'bg-indigo-100 text-indigo-700' },
  MEDICAL_1: { label: '의료1종', color: 'bg-green-100 text-green-700' },
  MEDICAL_2: { label: '의료2종', color: 'bg-teal-100 text-teal-700' },
  WORKERS_COMP: { label: '산재', color: 'bg-orange-100 text-orange-700' },
  AUTO_INS: { label: '자동차보험', color: 'bg-yellow-100 text-yellow-700' },
};

const GENDER_LABELS: Record<string, string> = { F: '여', M: '남', UNKNOWN: '미상' };
const MOBILITY_LABELS: Record<string, string> = { BEDRIDDEN: '와상', AMBULATORY: '보행' };
const PATIENT_GROUP_LABELS: Record<string, string> = {
  HIGHEST: '최고', HIGH: '고', MEDIUM: '중', LOW: '저', SELECT: '선택', UNRATED: '미평가',
};
const EVENT_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  ADMISSION: { label: '입원', color: 'bg-green-100 text-green-700' },
  DISCHARGE: { label: '퇴원', color: 'bg-gray-100 text-gray-700' },
  DEATH: { label: '사망', color: 'bg-red-100 text-red-700' },
  TRANSFER: { label: '전동', color: 'bg-blue-100 text-blue-700' },
};

// ── Masking Helpers ──

function maskName(name: string): string {
  if (!name) return '';
  return name[0] + '○○';
}

function maskPhone(phone: string): string {
  if (!phone) return '';
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length < 7) return phone;
  const first3 = digits.slice(0, 3);
  const last4 = digits.slice(-4);
  return `${first3}-****-${last4}`;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '-';
  return dateStr.slice(0, 10);
}

function todayString(): string {
  return new Date().toISOString().slice(0, 10);
}

function sixMonthsLater(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  return d.toISOString().slice(0, 10);
}

// ── Tabs ──

type TabKey = 'basic' | 'events' | 'vcodes' | 'treatments';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'basic', label: '기본정보' },
  { key: 'events', label: '이벤트이력' },
  { key: 'vcodes', label: 'V코드' },
  { key: 'treatments', label: '처치' },
];

// ── Component ──

export default function PatientDetailModal({ patientId, onClose }: PatientDetailModalProps) {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [activeTab, setActiveTab] = useState<TabKey>('basic');

  const { data: patient, isLoading } = useQuery<PatientDetail>({
    queryKey: ['patient-detail', patientId],
    queryFn: () => apiClient.get(`/api/patients/${patientId}`).then((r) => r.data),
    enabled: !!patientId,
  });

  const { data: departments } = useQuery<{ id: string; name: string }[]>({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
    enabled: !!patientId,
  });

  const invalidatePatient = () => {
    queryClient.invalidateQueries({ queryKey: ['patient-detail', patientId] });
    queryClient.invalidateQueries({ queryKey: ['patients'] });
  };

  return (
    <>
      <Modal isOpen={!!patientId} onClose={onClose} title="환자 상세" size="lg">
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <div className="text-gray-500 text-sm">불러오는 중...</div>
          </div>
        )}
        {patient && (
          <div>
            {/* Tab Navigation */}
            <div className="flex gap-1 border-b border-gray-200 mb-4">
              {TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === tab.key
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            {activeTab === 'basic' && (
              <BasicInfoTab
                patient={patient}
                departments={departments || []}
                toast={toast}
                invalidatePatient={invalidatePatient}
              />
            )}
            {activeTab === 'events' && (
              <EventsTab
                patient={patient}
                departments={departments || []}
                toast={toast}
                invalidatePatient={invalidatePatient}
              />
            )}
            {activeTab === 'vcodes' && (
              <VCodeTab
                patient={patient}
                toast={toast}
                invalidatePatient={invalidatePatient}
              />
            )}
            {activeTab === 'treatments' && <TreatmentsTab patient={patient} />}
          </div>
        )}
      </Modal>
      <ToastContainer />
    </>
  );
}

// ── Field Display Helper ──

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 mb-0.5">{label}</dt>
      <dd className="text-sm text-gray-900">{children || '-'}</dd>
    </div>
  );
}

// ── Tab 1: 기본정보 ──

interface TabProps {
  patient: PatientDetail;
  departments?: { id: string; name: string }[];
  toast: { success: (m: string) => void; error: (m: string) => void };
  invalidatePatient: () => void;
}

function BasicInfoTab({ patient, departments = [], toast, invalidatePatient }: TabProps) {
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({
    room_no: patient.room_no || '',
    bed_no: patient.bed_no || '',
    insurance_type: patient.insurance_type || '',
    mobility_type: patient.mobility_type || '',
    patient_group: patient.patient_group || '',
    infection_strain: patient.infection_strain || '',
    guardian_name: patient.guardian_name || '',
    billing_sms_phone: patient.billing_sms_phone || '',
  });

  // Event creation sub-state (for discharge / transfer buttons)
  const [eventAction, setEventAction] = useState<'DISCHARGE' | 'TRANSFER' | null>(null);
  const [transferForm, setTransferForm] = useState({
    event_date: todayString(),
    room_no: '',
    bed_no: '',
    department_id: '',
    memo: '',
  });

  const updateMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiClient.put(`/api/patients/${patient.id}`, data).then((r) => r.data),
    onSuccess: () => {
      toast.success('환자 정보가 수정되었습니다.');
      invalidatePatient();
      setEditMode(false);
    },
    onError: () => toast.error('수정에 실패했습니다.'),
  });

  const eventMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiClient.post(`/api/patients/${patient.id}/events`, data).then((r) => r.data),
    onSuccess: () => {
      toast.success(eventAction === 'DISCHARGE' ? '퇴원 처리되었습니다.' : '전동 처리되었습니다.');
      invalidatePatient();
      setEventAction(null);
    },
    onError: () => toast.error('처리에 실패했습니다.'),
  });

  const handleSaveEdit = () => {
    updateMutation.mutate(editForm);
  };

  const handleEventSubmit = () => {
    if (!eventAction) return;
    const payload: Record<string, unknown> = {
      event_type: eventAction,
      event_date: transferForm.event_date,
      memo: transferForm.memo || undefined,
    };
    if (eventAction === 'TRANSFER') {
      payload.room_no = transferForm.room_no;
      payload.bed_no = transferForm.bed_no;
      payload.department_id = transferForm.department_id || undefined;
    }
    eventMutation.mutate(payload);
  };

  const insurance = INSURANCE_LABELS[patient.insurance_type || ''];
  const activeDiseaseCode = patient.disease_codes?.find((dc) => dc.is_active);

  return (
    <div className="space-y-5">
      {/* Info Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
        <Field label="환자번호">{patient.patient_no}</Field>
        <Field label="차트번호">{patient.chart_no || '-'}</Field>
        <Field label="이름">{maskName(patient.name)}</Field>
        <Field label="성별">{GENDER_LABELS[patient.gender] || patient.gender}</Field>
        <Field label="부서">{patient.department?.name || '-'}</Field>
        <Field label="호실/침대">
          {editMode ? (
            <div className="flex gap-1">
              <input
                className="input text-sm w-16"
                value={editForm.room_no}
                onChange={(e) => setEditForm({ ...editForm, room_no: e.target.value })}
                placeholder="호실"
              />
              <span className="text-gray-400 self-center">-</span>
              <input
                className="input text-sm w-16"
                value={editForm.bed_no}
                onChange={(e) => setEditForm({ ...editForm, bed_no: e.target.value })}
                placeholder="침대"
              />
            </div>
          ) : (
            `${patient.room_no || '-'}-${patient.bed_no || '-'}`
          )}
        </Field>
        <Field label="보험유형">
          {editMode ? (
            <select
              className="input text-sm"
              value={editForm.insurance_type}
              onChange={(e) => setEditForm({ ...editForm, insurance_type: e.target.value })}
            >
              <option value="">선택</option>
              {Object.entries(INSURANCE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          ) : insurance ? (
            <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${insurance.color}`}>
              {insurance.label}
            </span>
          ) : (
            '-'
          )}
        </Field>
        <Field label="거동유형">
          {editMode ? (
            <select
              className="input text-sm"
              value={editForm.mobility_type}
              onChange={(e) => setEditForm({ ...editForm, mobility_type: e.target.value })}
            >
              <option value="">선택</option>
              <option value="BEDRIDDEN">와상</option>
              <option value="AMBULATORY">보행</option>
            </select>
          ) : (
            MOBILITY_LABELS[patient.mobility_type || ''] || '-'
          )}
        </Field>
        <Field label="환자군">
          {editMode ? (
            <select
              className="input text-sm"
              value={editForm.patient_group}
              onChange={(e) => setEditForm({ ...editForm, patient_group: e.target.value })}
            >
              {Object.entries(PATIENT_GROUP_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          ) : (
            PATIENT_GROUP_LABELS[patient.patient_group] || patient.patient_group
          )}
        </Field>
        <Field label="감염균">
          {editMode ? (
            <input
              className="input text-sm"
              value={editForm.infection_strain}
              onChange={(e) => setEditForm({ ...editForm, infection_strain: e.target.value })}
            />
          ) : patient.infection_strain ? (
            <span className="text-red-600 font-medium">{patient.infection_strain}</span>
          ) : (
            '-'
          )}
        </Field>
      </div>

      {/* Specializations */}
      <div>
        <dt className="text-xs font-medium text-gray-500 mb-1">특이사항</dt>
        <dd className="flex flex-wrap gap-1">
          {patient.specializations && patient.specializations.length > 0 ? (
            patient.specializations.map((s, i) => (
              <span key={i} className="inline-block bg-gray-100 text-gray-700 text-xs px-2 py-0.5 rounded">
                {s}
              </span>
            ))
          ) : (
            <span className="text-sm text-gray-400">없음</span>
          )}
        </dd>
      </div>

      {/* Diaper Info */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
        <Field label="기저귀">
          {patient.diaper_state || '-'}
          {patient.diaper_price != null && (
            <span className="text-gray-500 ml-1">({patient.diaper_price.toLocaleString()}원)</span>
          )}
          {(patient.diaper_start_date || patient.diaper_end_date) && (
            <div className="text-xs text-gray-400 mt-0.5">
              {formatDate(patient.diaper_start_date)} ~ {formatDate(patient.diaper_end_date)}
            </div>
          )}
        </Field>
        <Field label="보호자">
          {editMode ? (
            <input
              className="input text-sm"
              value={editForm.guardian_name}
              onChange={(e) => setEditForm({ ...editForm, guardian_name: e.target.value })}
            />
          ) : (
            maskName(patient.guardian_name || '')
          )}
        </Field>
        <Field label="청구SMS">
          {editMode ? (
            <input
              className="input text-sm"
              value={editForm.billing_sms_phone}
              onChange={(e) => setEditForm({ ...editForm, billing_sms_phone: e.target.value })}
            />
          ) : (
            maskPhone(patient.billing_sms_phone || '')
          )}
        </Field>
      </div>

      {/* Primary Disease Code */}
      {activeDiseaseCode && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <dt className="text-xs font-medium text-gray-500 mb-1">주상병</dt>
          <dd className="text-sm">
            <span className="font-medium text-blue-700">
              {activeDiseaseCode.disease_code?.code || activeDiseaseCode.code}
            </span>
            <span className="ml-2 text-gray-700">
              {activeDiseaseCode.disease_code?.name || activeDiseaseCode.name}
            </span>
            {activeDiseaseCode.expires_at && (
              <span className="ml-2 text-xs text-gray-500">
                (만료: {formatDate(activeDiseaseCode.expires_at)})
              </span>
            )}
          </dd>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2 pt-2 border-t border-gray-100">
        {editMode ? (
          <>
            <button
              className="btn-primary text-sm"
              onClick={handleSaveEdit}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? '저장 중...' : '저장'}
            </button>
            <button className="btn-secondary text-sm" onClick={() => setEditMode(false)}>
              취소
            </button>
          </>
        ) : (
          <>
            <button className="btn-primary text-sm" onClick={() => setEditMode(true)}>
              수정
            </button>
            <button
              className="btn-secondary text-sm"
              onClick={() => {
                setEventAction('DISCHARGE');
                setTransferForm({ ...transferForm, event_date: todayString(), memo: '' });
              }}
            >
              퇴원
            </button>
            <button
              className="btn-secondary text-sm"
              onClick={() => {
                setEventAction('TRANSFER');
                setTransferForm({ event_date: todayString(), room_no: '', bed_no: '', department_id: '', memo: '' });
              }}
            >
              전동
            </button>
          </>
        )}
      </div>

      {/* Event Action Inline Form (Discharge/Transfer) */}
      {eventAction && (
        <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-3">
          <h4 className="text-sm font-semibold text-gray-700">
            {eventAction === 'DISCHARGE' ? '퇴원 처리' : '전동 처리'}
          </h4>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">날짜</label>
            <input
              type="date"
              className="input text-sm"
              value={transferForm.event_date}
              onChange={(e) => setTransferForm({ ...transferForm, event_date: e.target.value })}
            />
          </div>
          {eventAction === 'TRANSFER' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">호실</label>
                  <input
                    className="input text-sm"
                    value={transferForm.room_no}
                    onChange={(e) => setTransferForm({ ...transferForm, room_no: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">침대</label>
                  <input
                    className="input text-sm"
                    value={transferForm.bed_no}
                    onChange={(e) => setTransferForm({ ...transferForm, bed_no: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">부서</label>
                <select
                  className="input text-sm"
                  value={transferForm.department_id}
                  onChange={(e) => setTransferForm({ ...transferForm, department_id: e.target.value })}
                >
                  <option value="">선택하세요</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">메모</label>
            <textarea
              className="input text-sm"
              rows={2}
              value={transferForm.memo}
              onChange={(e) => setTransferForm({ ...transferForm, memo: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <button
              className="btn-primary text-sm"
              onClick={handleEventSubmit}
              disabled={eventMutation.isPending}
            >
              {eventMutation.isPending ? '처리 중...' : '확인'}
            </button>
            <button className="btn-secondary text-sm" onClick={() => setEventAction(null)}>
              취소
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Tab 2: 이벤트이력 ──

function EventsTab({ patient, departments = [], toast, invalidatePatient }: TabProps) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    event_type: 'DISCHARGE',
    event_date: todayString(),
    room_no: '',
    bed_no: '',
    department_id: '',
    memo: '',
  });

  const createEvent = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiClient.post(`/api/patients/${patient.id}/events`, data).then((r) => r.data),
    onSuccess: () => {
      toast.success('이벤트가 등록되었습니다.');
      invalidatePatient();
      setShowForm(false);
      setForm({ event_type: 'DISCHARGE', event_date: todayString(), room_no: '', bed_no: '', department_id: '', memo: '' });
    },
    onError: () => toast.error('이벤트 등록에 실패했습니다.'),
  });

  const handleSubmit = () => {
    const payload: Record<string, unknown> = {
      event_type: form.event_type,
      event_date: form.event_date,
      memo: form.memo || undefined,
    };
    if (form.event_type === 'TRANSFER') {
      payload.room_no = form.room_no;
      payload.bed_no = form.bed_no;
      payload.department_id = form.department_id || undefined;
    }
    createEvent.mutate(payload);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-gray-700">이벤트 이력</h4>
        <button className="btn-primary text-xs px-3 py-1" onClick={() => setShowForm(!showForm)}>
          + 이벤트 등록
        </button>
      </div>

      {/* Inline Form */}
      {showForm && (
        <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">이벤트 유형</label>
              <select
                className="input text-sm"
                value={form.event_type}
                onChange={(e) => setForm({ ...form, event_type: e.target.value })}
              >
                <option value="DISCHARGE">퇴원</option>
                <option value="DEATH">사망</option>
                <option value="TRANSFER">전동</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">날짜</label>
              <input
                type="date"
                className="input text-sm"
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              />
            </div>
          </div>
          {form.event_type === 'TRANSFER' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">호실</label>
                  <input
                    className="input text-sm"
                    value={form.room_no}
                    onChange={(e) => setForm({ ...form, room_no: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">침대</label>
                  <input
                    className="input text-sm"
                    value={form.bed_no}
                    onChange={(e) => setForm({ ...form, bed_no: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">부서</label>
                <select
                  className="input text-sm"
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                >
                  <option value="">선택하세요</option>
                  {departments?.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">메모</label>
            <textarea
              className="input text-sm"
              rows={2}
              value={form.memo}
              onChange={(e) => setForm({ ...form, memo: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <button
              className="btn-primary text-sm"
              onClick={handleSubmit}
              disabled={createEvent.isPending}
            >
              {createEvent.isPending ? '등록 중...' : '등록'}
            </button>
            <button className="btn-secondary text-sm" onClick={() => setShowForm(false)}>
              취소
            </button>
          </div>
        </div>
      )}

      {/* Events Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">날짜</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">유형</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">호실</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">메모</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">등록자</th>
            </tr>
          </thead>
          <tbody>
            {patient.events.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-6 text-gray-400">
                  이벤트가 없습니다.
                </td>
              </tr>
            ) : (
              patient.events.map((ev) => {
                const evType = EVENT_TYPE_LABELS[ev.event_type] || { label: ev.event_type, color: 'bg-gray-100 text-gray-700' };
                return (
                  <tr key={ev.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-2 px-2">{formatDate(ev.event_date)}</td>
                    <td className="py-2 px-2">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${evType.color}`}>
                        {evType.label}
                      </span>
                    </td>
                    <td className="py-2 px-2">{ev.room_no || '-'}</td>
                    <td className="py-2 px-2 text-gray-600 max-w-[200px] truncate">{ev.memo || '-'}</td>
                    <td className="py-2 px-2">{ev.creator?.display_name || ev.created_by || '-'}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Tab 3: V코드 ──

function VCodeTab({ patient, toast, invalidatePatient }: Omit<TabProps, 'departments'>) {
  const [showForm, setShowForm] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedCode, setSelectedCode] = useState<{ code: string; name: string } | null>(null);
  const [codeForm, setCodeForm] = useState({
    registered_at: todayString(),
    expires_at: sixMonthsLater(),
    note: '',
  });

  const activeCodes = useMemo(
    () => patient.disease_codes?.filter((dc) => dc.is_active) || [],
    [patient.disease_codes],
  );

  const { data: searchResults } = useQuery<{ code: string; name: string }[]>({
    queryKey: ['disease-codes-search', searchText],
    queryFn: () =>
      apiClient
        .get('/api/patients/disease-codes', { params: { search: searchText } })
        .then((r) => r.data),
    enabled: searchText.length >= 1,
  });

  const createDiseaseCode = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiClient.post(`/api/patients/${patient.id}/disease-codes`, data).then((r) => r.data),
    onSuccess: () => {
      toast.success('V코드가 등록되었습니다.');
      invalidatePatient();
      setShowForm(false);
      setSelectedCode(null);
      setSearchText('');
      setCodeForm({ registered_at: todayString(), expires_at: sixMonthsLater(), note: '' });
    },
    onError: () => toast.error('V코드 등록에 실패했습니다.'),
  });

  const deactivateCode = useMutation({
    mutationFn: (dcId: string) =>
      apiClient.put(`/api/patients/${patient.id}`, {
        disease_code_id: dcId,
        disease_code_active: false,
      }).then((r) => r.data),
    onSuccess: () => {
      toast.success('V코드가 해제되었습니다.');
      invalidatePatient();
    },
    onError: () => toast.error('V코드 해제에 실패했습니다.'),
  });

  const reRegisterCode = (dc: DiseaseCode) => {
    // Deactivate current, then create new
    deactivateCode.mutate(dc.id, {
      onSuccess: () => {
        createDiseaseCode.mutate({
          code: dc.disease_code?.code || dc.code,
          name: dc.disease_code?.name || dc.name,
          registered_at: todayString(),
          expires_at: sixMonthsLater(),
        });
      },
    });
  };

  const handleSubmit = () => {
    if (!selectedCode) return;
    createDiseaseCode.mutate({
      code: selectedCode.code,
      name: selectedCode.name,
      registered_at: codeForm.registered_at,
      expires_at: codeForm.expires_at,
      note: codeForm.note || undefined,
    });
  };

  return (
    <div className="space-y-4">
      {/* Active V-Codes */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-semibold text-gray-700">활성 V코드</h4>
          <button className="btn-primary text-xs px-3 py-1" onClick={() => setShowForm(!showForm)}>
            + V코드 등록
          </button>
        </div>
        {activeCodes.length === 0 ? (
          <p className="text-sm text-gray-400 py-2">활성 V코드가 없습니다.</p>
        ) : (
          <div className="space-y-2">
            {activeCodes.map((dc) => (
              <div key={dc.id} className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                <div className="text-sm">
                  <span className="font-medium text-blue-700">{dc.disease_code?.code || dc.code}</span>
                  <span className="ml-2 text-gray-700">{dc.disease_code?.name || dc.name}</span>
                  <span className="ml-2 text-xs text-gray-500">
                    등록: {formatDate(dc.registered_at)} / 만료: {formatDate(dc.expires_at)}
                  </span>
                </div>
                <div className="flex gap-1">
                  <button
                    className="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                    onClick={() => reRegisterCode(dc)}
                    disabled={deactivateCode.isPending || createDiseaseCode.isPending}
                  >
                    재등록
                  </button>
                  <button
                    className="text-xs px-2 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 transition-colors"
                    onClick={() => deactivateCode.mutate(dc.id)}
                    disabled={deactivateCode.isPending}
                  >
                    해제
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Registration Form */}
      {showForm && (
        <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-3">
          <h4 className="text-sm font-semibold text-gray-700">V코드 등록</h4>
          <div className="relative">
            <label className="block text-xs font-medium text-gray-600 mb-1">질병코드 검색</label>
            <input
              className="input text-sm"
              placeholder="코드 또는 질병명 입력..."
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setSelectedCode(null);
              }}
            />
            {searchResults && searchResults.length > 0 && !selectedCode && (
              <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                {searchResults.map((r) => (
                  <button
                    key={r.code}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50 transition-colors"
                    onClick={() => {
                      setSelectedCode(r);
                      setSearchText(`${r.code} - ${r.name}`);
                    }}
                  >
                    <span className="font-medium text-blue-600">{r.code}</span>
                    <span className="ml-2 text-gray-700">{r.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {selectedCode && (
            <div className="text-xs bg-blue-50 border border-blue-100 rounded px-2 py-1 text-blue-700">
              선택됨: {selectedCode.code} - {selectedCode.name}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">등록일</label>
              <input
                type="date"
                className="input text-sm"
                value={codeForm.registered_at}
                onChange={(e) => setCodeForm({ ...codeForm, registered_at: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">만료일</label>
              <input
                type="date"
                className="input text-sm"
                value={codeForm.expires_at}
                onChange={(e) => setCodeForm({ ...codeForm, expires_at: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">비고</label>
            <textarea
              className="input text-sm"
              rows={2}
              value={codeForm.note}
              onChange={(e) => setCodeForm({ ...codeForm, note: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <button
              className="btn-primary text-sm"
              onClick={handleSubmit}
              disabled={!selectedCode || createDiseaseCode.isPending}
            >
              {createDiseaseCode.isPending ? '등록 중...' : '등록'}
            </button>
            <button className="btn-secondary text-sm" onClick={() => setShowForm(false)}>
              취소
            </button>
          </div>
        </div>
      )}

      {/* All Disease Codes History */}
      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-2">V코드 이력</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">코드</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">질병명</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">등록일</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">만료일</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">상태</th>
                <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">비고</th>
              </tr>
            </thead>
            <tbody>
              {(!patient.disease_codes || patient.disease_codes.length === 0) ? (
                <tr>
                  <td colSpan={6} className="text-center py-6 text-gray-400">
                    V코드 이력이 없습니다.
                  </td>
                </tr>
              ) : (
                patient.disease_codes.map((dc) => (
                  <tr key={dc.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-2 px-2 font-medium text-blue-600">
                      {dc.disease_code?.code || dc.code}
                    </td>
                    <td className="py-2 px-2">{dc.disease_code?.name || dc.name}</td>
                    <td className="py-2 px-2">{formatDate(dc.registered_at)}</td>
                    <td className="py-2 px-2">{formatDate(dc.expires_at)}</td>
                    <td className="py-2 px-2">
                      {dc.is_active ? (
                        <span className="inline-block bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded font-medium">
                          활성
                        </span>
                      ) : (
                        <span className="inline-block bg-gray-100 text-gray-500 text-xs px-2 py-0.5 rounded font-medium">
                          비활성
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-gray-600">{dc.note || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Tab 4: 처치 ──

function TreatmentsTab({ patient }: { patient: PatientDetail }) {
  return (
    <div className="space-y-4">
      <h4 className="text-sm font-semibold text-gray-700">처치 내역</h4>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">처치유형</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">시작일</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">종료일</th>
              <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">비고</th>
            </tr>
          </thead>
          <tbody>
            {(!patient.treatments || patient.treatments.length === 0) ? (
              <tr>
                <td colSpan={4} className="text-center py-6 text-gray-400">
                  처치 내역이 없습니다.
                </td>
              </tr>
            ) : (
              patient.treatments.map((t) => (
                <tr key={t.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-2 px-2">{t.treatment_type?.name || '-'}</td>
                  <td className="py-2 px-2">{formatDate(t.start_date)}</td>
                  <td className="py-2 px-2">{formatDate(t.end_date)}</td>
                  <td className="py-2 px-2 text-gray-600">{t.note || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400">* 처치유형 관리는 별도 기능에서 설정합니다.</p>
    </div>
  );
}
