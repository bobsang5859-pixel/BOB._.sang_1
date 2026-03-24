import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import type { RequestType } from '../../types';
import type { SelectedItemEntry } from '../../components/SelectedItemsPanel';

import RegularForm from '../../components/request-forms/RegularForm';
import MedicalForm from '../../components/request-forms/MedicalForm';
import DiaperForm from '../../components/request-forms/DiaperForm';
import NightSnackForm from '../../components/request-forms/NightSnackForm';
import AdhocForm from '../../components/request-forms/AdhocForm';
import EquipmentForm from '../../components/request-forms/EquipmentForm';

const REQUEST_TYPES: { value: RequestType; label: string }[] = [
  { value: 'CONSUMABLE_REGULAR', label: '정기소모품' },
  { value: 'CONSUMABLE_MEDICAL', label: '의료소모품' },
  { value: 'DIAPER', label: '기저귀' },
  { value: 'NIGHT_SNACK', label: '야간간식' },
  { value: 'ADHOC', label: '비정기' },
  { value: 'EQUIPMENT', label: '비품' },
];

const SCHEDULE_EXEMPT_TYPES: RequestType[] = ['ADHOC', 'EQUIPMENT'];

export default function RequestCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  // Step 1: type selection, Step 2: form
  const [requestType, setRequestType] = useState<RequestType | null>(null);
  const [isEmergency, setIsEmergency] = useState(false);
  const [note, setNote] = useState('');
  const [items, setItems] = useState<SelectedItemEntry[]>([]);
  const [error, setError] = useState('');

  // Equipment-specific state
  const [equipmentRequestType, setEquipmentRequestType] = useState('OWN');
  const [equipmentUnitIds, setEquipmentUnitIds] = useState<string[]>([]);
  const [attachmentUrls, setAttachmentUrls] = useState<string[]>([]);

  // Fetch schedule for current request type
  const { data: scheduleData } = useQuery({
    queryKey: ['ward-request-schedule', requestType],
    queryFn: () =>
      apiClient
        .get('/api/ward-requests/schedules', {
          params: { request_type: requestType, active: true },
        })
        .then((r) => r.data),
    enabled: !!requestType,
  });

  const schedule = useMemo(() => {
    if (!scheduleData) return null;
    // API may return an array or a single object
    const list = Array.isArray(scheduleData) ? scheduleData : scheduleData?.items ?? [];
    return list.length > 0 ? list[0] : null;
  }, [scheduleData]);

  const isScheduleExempt = requestType ? SCHEDULE_EXEMPT_TYPES.includes(requestType) : false;

  const createMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiClient.post('/api/ward-requests', data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ward-requests'] });
    },
  });

  const handleSubmit = async (asDraft: boolean) => {
    setError('');
    if (!requestType) {
      setError('신청 유형을 선택해주세요.');
      return;
    }
    if (items.length === 0) {
      setError('품목을 1개 이상 추가해주세요.');
      return;
    }

    const payload: Record<string, unknown> = {
      request_type: requestType,
      is_emergency: isEmergency,
      note: note || undefined,
      submit: !asDraft,
      items: items.map((i) => ({
        item_id: i.item_id ?? undefined,
        custom_name: i.custom_name ?? undefined,
        custom_spec: i.custom_spec ?? undefined,
        custom_link: i.custom_link ?? undefined,
        requested_qty: i.requested_qty,
        baseline_qty: i.baseline_qty ?? undefined,
        diff_pct: i.diff_pct ?? undefined,
        note: i.note || undefined,
      })),
    };

    // Equipment-specific fields
    if (requestType === 'EQUIPMENT') {
      payload.equipment_request_type = equipmentRequestType;
      if (equipmentUnitIds.length > 0) {
        payload.equipment_unit_ids = equipmentUnitIds;
      }
      if (attachmentUrls.length > 0) {
        payload.attachment_urls = attachmentUrls;
      }
    }

    try {
      await createMutation.mutateAsync(payload);
      navigate('/requests');
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || '신청 생성에 실패했습니다.');
    }
  };

  const handleTypeSelect = (type: RequestType) => {
    if (type !== requestType) {
      setRequestType(type);
      setItems([]);
      setEquipmentRequestType('OWN');
      setEquipmentUnitIds([]);
      setAttachmentUrls([]);
      setError('');
    }
  };

  const renderForm = () => {
    const formProps = {
      items,
      onItemsChange: setItems,
      equipmentRequestType,
      onEquipmentRequestTypeChange: setEquipmentRequestType,
      equipmentUnitIds,
      onEquipmentUnitIdsChange: setEquipmentUnitIds,
      attachmentUrls,
      onAttachmentUrlsChange: setAttachmentUrls,
    };

    switch (requestType) {
      case 'CONSUMABLE_REGULAR':
        return <RegularForm {...formProps} />;
      case 'CONSUMABLE_MEDICAL':
        return <MedicalForm {...formProps} />;
      case 'DIAPER':
        return <DiaperForm {...formProps} />;
      case 'NIGHT_SNACK':
        return <NightSnackForm {...formProps} />;
      case 'ADHOC':
        return <AdhocForm {...formProps} />;
      case 'EQUIPMENT':
        return <EquipmentForm {...formProps} />;
      default:
        return null;
    }
  };

  return (
    <div>
      {/* Page Header */}
      <div className="page-header">
        <h1 className="page-title">신규 신청</h1>
        <p className="page-subtitle">부서 소모품/비품 신청서 작성</p>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Schedule Banner */}
      {requestType && schedule && (
        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
          {'\uD83D\uDCC5'} {schedule.period_label} 신청 기간: {schedule.open_from} ~ {schedule.open_to}
        </div>
      )}
      {requestType && !schedule && !isScheduleExempt && (
        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800">
          {'\u26A0\uFE0F'} 현재 신청 기간이 아닙니다
        </div>
      )}

      {/* Step 1: Request Type Selection */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4">신청 유형</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          {REQUEST_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => handleTypeSelect(t.value)}
              className={`px-4 py-3 rounded-lg text-sm font-medium border-2 transition-colors ${
                requestType === t.value
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:bg-blue-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Emergency & Note */}
      {requestType && (
        <div className="card mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isEmergency}
                onChange={(e) => setIsEmergency(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700 font-medium">긴급 신청</span>
            </label>

            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                신청자
              </label>
              <div className="input bg-gray-50 text-sm">{user?.display_name || '-'}</div>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">비고</label>
            <textarea
              className="input"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="비고사항을 입력하세요"
            />
          </div>
        </div>
      )}

      {/* Step 2: Type-specific Form */}
      {requestType && (
        <div className="card mb-6">{renderForm()}</div>
      )}

      {/* Bottom Actions */}
      {requestType && (
        <div className="flex justify-end gap-3">
          <button className="btn-secondary" onClick={() => navigate('/requests')}>
            취소
          </button>
          <button
            className="btn-secondary"
            onClick={() => handleSubmit(true)}
            disabled={createMutation.isPending}
          >
            임시저장
          </button>
          <button
            className="btn-primary"
            onClick={() => handleSubmit(false)}
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? '제출 중...' : '제출'}
          </button>
        </div>
      )}
    </div>
  );
}
