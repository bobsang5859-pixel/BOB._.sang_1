import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import Modal from '../../components/Modal';
import DataTable, { Column } from '../../components/DataTable';
import ItemSearchCombobox from '../../components/ItemSearchCombobox';
import { useToast } from '../../components/Toast';

/* ── Sub-section selector ── */
const sections = [
  { key: 'app', label: '앱 설정' },
  { key: 'schedules', label: '신청 일정' },
  { key: 'baselines', label: '사용기준' },
  { key: 'treatments', label: '진료유형 매핑' },
  { key: 'rules', label: '규칙 실행' },
] as const;
type SectionKey = (typeof sections)[number]['key'];

/* ── Type Helpers ── */
interface Schedule {
  id: string;
  request_type: string;
  period_label: string;
  open_from: string;
  open_to: string;
}
interface Baseline {
  id: string;
  item_id: string;
  item?: { name: string; item_code: string };
  department_scope?: string;
  period_type: string;
  qty_per_patient: number;
  effective_from: string;
}
interface TreatmentType {
  id: string;
  name: string;
  code?: string;
  supply_maps?: SupplyMap[];
}
interface SupplyMap {
  id: string;
  item_id: string;
  item?: { name: string };
  qty_per_day?: number;
  qty_per_week?: number;
}
interface RuleItem {
  id: string;
  name: string;
  display_name?: string;
  description?: string;
  last_run_at?: string;
}

export default function SettingsTab() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [section, setSection] = useState<SectionKey>('app');

  return (
    <div>
      <ToastContainer />

      {/* Section pills */}
      <div className="flex flex-wrap gap-2 mb-6">
        {sections.map((s) => (
          <button
            key={s.key}
            onClick={() => setSection(s.key)}
            className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
              section === s.key
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'app' && <AppSettingsSection />}
      {section === 'schedules' && <SchedulesSection />}
      {section === 'baselines' && <BaselinesSection />}
      {section === 'treatments' && <TreatmentsSection />}
      {section === 'rules' && <RulesSection />}
    </div>
  );
}

/* ════════════════════════════════════════════
   1. App Settings (key-value)
   ════════════════════════════════════════════ */
function AppSettingsSection() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [editKey, setEditKey] = useState('');
  const [editValue, setEditValue] = useState('');

  const { data: settings, isLoading } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => apiClient.get('/api/system/settings').then((r) => r.data),
  });

  const updateSetting = useMutation({
    mutationFn: (data: { key: string; value: string }) =>
      apiClient.put('/api/system/settings', data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-settings'] });
      toast.success('설정이 저장되었습니다.');
      setEditKey('');
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '설정 저장 실패'),
  });

  return (
    <div className="card">
      <h2 className="text-lg font-semibold mb-4">애플리케이션 설정</h2>
      {isLoading ? (
        <p className="text-gray-400 py-4">로딩 중...</p>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>키</th>
              <th>값</th>
              <th>설명</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody>
            {settings?.map((s: any) => (
              <tr key={s.id || s.key}>
                <td className="font-mono text-sm">{s.key}</td>
                <td>
                  {editKey === s.key ? (
                    <input
                      className="input"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') updateSetting.mutate({ key: s.key, value: editValue });
                        if (e.key === 'Escape') setEditKey('');
                      }}
                      autoFocus
                    />
                  ) : (
                    <span className="text-sm">{s.value}</span>
                  )}
                </td>
                <td className="text-sm text-gray-500">{s.description}</td>
                <td>
                  {editKey === s.key ? (
                    <div className="flex gap-1">
                      <button
                        className="btn-primary text-xs py-1 px-2"
                        onClick={() => updateSetting.mutate({ key: s.key, value: editValue })}
                        disabled={updateSetting.isPending}
                      >
                        저장
                      </button>
                      <button className="btn-secondary text-xs py-1 px-2" onClick={() => setEditKey('')}>
                        취소
                      </button>
                    </div>
                  ) : (
                    <button
                      className="text-blue-600 hover:text-blue-800 text-xs"
                      onClick={() => { setEditKey(s.key); setEditValue(s.value); }}
                    >
                      편집
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════
   2. Request Schedules
   ════════════════════════════════════════════ */
function SchedulesSection() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [form, setForm] = useState({ request_type: '', period_label: '', open_from: '', open_to: '' });

  const { data: schedules = [], isLoading } = useQuery<Schedule[]>({
    queryKey: ['ward-request-schedules'],
    queryFn: () => apiClient.get('/api/ward-requests/schedules').then((r) => r.data),
  });

  const saveMutation = useMutation({
    mutationFn: (data: typeof form & { id?: string }) =>
      data.id
        ? apiClient.put(`/api/ward-requests/schedules/${data.id}`, data).then((r) => r.data)
        : apiClient.post('/api/ward-requests/schedules', data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ward-request-schedules'] });
      toast.success(editing ? '일정이 수정되었습니다.' : '일정이 추가되었습니다.');
      closeModal();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '저장 실패'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/ward-requests/schedules/${id}`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ward-request-schedules'] });
      toast.success('일정이 삭제되었습니다.');
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '삭제 실패'),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ request_type: '', period_label: '', open_from: '', open_to: '' });
    setModalOpen(true);
  };

  const openEdit = (s: Schedule) => {
    setEditing(s);
    setForm({ request_type: s.request_type, period_label: s.period_label, open_from: s.open_from, open_to: s.open_to });
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const handleSubmit = () => {
    if (!form.request_type || !form.open_from || !form.open_to) {
      toast.error('필수 필드를 입력해주세요.');
      return;
    }
    saveMutation.mutate(editing ? { ...form, id: editing.id } : form);
  };

  const REQUEST_TYPES = [
    'CONSUMABLE_REGULAR', 'CONSUMABLE_MEDICAL', 'DIAPER', 'NIGHT_SNACK', 'ADHOC', 'EQUIPMENT',
  ];

  const columns: Column<Schedule>[] = [
    { key: 'request_type', label: '신청유형' },
    { key: 'period_label', label: '기간명' },
    { key: 'open_from', label: '시작' },
    { key: 'open_to', label: '종료' },
    {
      key: 'actions',
      label: '',
      render: (s) => (
        <button
          className="text-red-500 hover:text-red-700 text-xs"
          onClick={(e) => { e.stopPropagation(); if (window.confirm('삭제하시겠습니까?')) deleteMutation.mutate(s.id); }}
        >
          삭제
        </button>
      ),
    },
  ];

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">신청 일정</h2>
        <button className="btn-primary text-sm" onClick={openCreate}>+ 일정 추가</button>
      </div>
      <DataTable columns={columns} data={schedules} loading={isLoading} onRowClick={openEdit} emptyMessage="일정이 없습니다." />

      <Modal isOpen={modalOpen} onClose={closeModal} title={editing ? '일정 수정' : '일정 추가'}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">신청 유형 *</label>
            <select className="input w-full" value={form.request_type} onChange={(e) => setForm((p) => ({ ...p, request_type: e.target.value }))}>
              <option value="">선택</option>
              {REQUEST_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">기간명</label>
            <input className="input w-full" value={form.period_label} onChange={(e) => setForm((p) => ({ ...p, period_label: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">시작일 *</label>
              <input type="date" className="input w-full" value={form.open_from} onChange={(e) => setForm((p) => ({ ...p, open_from: e.target.value }))} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">종료일 *</label>
              <input type="date" className="input w-full" value={form.open_to} onChange={(e) => setForm((p) => ({ ...p, open_to: e.target.value }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
            <button className="btn-secondary" onClick={closeModal}>취소</button>
            <button className="btn-primary" onClick={handleSubmit} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? '저장 중...' : editing ? '수정' : '추가'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ════════════════════════════════════════════
   3. Usage Baselines
   ════════════════════════════════════════════ */
function BaselinesSection() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    item_id: '',
    item_name: '',
    department_scope: '',
    period_type: 'DAILY',
    qty_per_patient: 0,
    effective_from: '',
  });

  const { data: baselines = [], isLoading } = useQuery<Baseline[]>({
    queryKey: ['baselines'],
    queryFn: () => apiClient.get('/api/baselines').then((r) => r.data),
  });

  const createBaseline = useMutation({
    mutationFn: (data: Omit<typeof form, 'item_name'>) =>
      apiClient.post('/api/baselines', data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['baselines'] });
      toast.success('사용기준이 추가되었습니다.');
      setModalOpen(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '추가 실패'),
  });

  const handleSubmit = () => {
    if (!form.item_id || !form.effective_from) {
      toast.error('품목과 적용일을 입력해주세요.');
      return;
    }
    const { item_name, ...data } = form;
    createBaseline.mutate(data);
  };

  // Group by item
  const grouped = baselines.reduce<Record<string, Baseline[]>>((acc, b) => {
    const key = b.item?.name ?? b.item_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(b);
    return acc;
  }, {});

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">사용기준</h2>
        <button className="btn-primary text-sm" onClick={() => setModalOpen(true)}>+ 기준 추가</button>
      </div>

      {isLoading ? (
        <p className="text-gray-400 py-4">로딩 중...</p>
      ) : Object.keys(grouped).length === 0 ? (
        <p className="text-gray-400 py-4">사용기준이 없습니다.</p>
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([itemName, items]) => (
            <div key={itemName} className="border border-gray-200 rounded-lg">
              <div className="px-4 py-2 bg-gray-50 font-medium text-sm border-b border-gray-200">
                {itemName}
              </div>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>부서 범위</th>
                    <th>기간유형</th>
                    <th>환자당 수량</th>
                    <th>적용일</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((b) => (
                    <tr key={b.id}>
                      <td className="text-sm">{b.department_scope || '전체'}</td>
                      <td className="text-sm">{b.period_type}</td>
                      <td className="text-sm">{b.qty_per_patient}</td>
                      <td className="text-sm">{b.effective_from?.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="사용기준 추가">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">품목 검색 *</label>
            {form.item_id ? (
              <div className="flex items-center gap-2">
                <span className="text-sm">{form.item_name}</span>
                <button className="text-xs text-red-500" onClick={() => setForm((p) => ({ ...p, item_id: '', item_name: '' }))}>변경</button>
              </div>
            ) : (
              <ItemSearchCombobox onSelect={(item) => setForm((p) => ({ ...p, item_id: item.id, item_name: item.name }))} />
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">부서 범위</label>
            <input className="input w-full" placeholder="미입력 시 전체" value={form.department_scope} onChange={(e) => setForm((p) => ({ ...p, department_scope: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">기간 유형</label>
              <select className="input w-full" value={form.period_type} onChange={(e) => setForm((p) => ({ ...p, period_type: e.target.value }))}>
                <option value="DAILY">DAILY</option>
                <option value="WEEKLY">WEEKLY</option>
                <option value="MONTHLY">MONTHLY</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">환자당 수량</label>
              <input type="number" className="input w-full" value={form.qty_per_patient} onChange={(e) => setForm((p) => ({ ...p, qty_per_patient: Number(e.target.value) }))} />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">적용일 *</label>
            <input type="date" className="input w-full" value={form.effective_from} onChange={(e) => setForm((p) => ({ ...p, effective_from: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
            <button className="btn-secondary" onClick={() => setModalOpen(false)}>취소</button>
            <button className="btn-primary" onClick={handleSubmit} disabled={createBaseline.isPending}>
              {createBaseline.isPending ? '저장 중...' : '추가'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ════════════════════════════════════════════
   4. Treatment Type Mappings
   ════════════════════════════════════════════ */
function TreatmentsSection() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [selectedTypeId, setSelectedTypeId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [mapForm, setMapForm] = useState({ item_id: '', item_name: '', qty_per_day: 0, qty_per_week: 0 });

  const { data: treatmentTypes = [], isLoading } = useQuery<TreatmentType[]>({
    queryKey: ['treatment-types'],
    queryFn: () => apiClient.get('/api/treatment-types').then((r) => r.data),
  });

  const selectedType = treatmentTypes.find((t) => t.id === selectedTypeId);
  const supplyMaps = selectedType?.supply_maps ?? [];

  const addMapping = useMutation({
    mutationFn: (data: { treatment_type_id: string; item_id: string; qty_per_day: number; qty_per_week: number }) =>
      apiClient.post(`/api/treatment-types/${data.treatment_type_id}/supply-maps`, data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['treatment-types'] });
      toast.success('매핑이 추가되었습니다.');
      setModalOpen(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '매핑 추가 실패'),
  });

  const deleteMapping = useMutation({
    mutationFn: ({ typeId, mapId }: { typeId: string; mapId: string }) =>
      apiClient.delete(`/api/treatment-types/${typeId}/supply-maps/${mapId}`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['treatment-types'] });
      toast.success('매핑이 삭제되었습니다.');
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '삭제 실패'),
  });

  const handleAddSubmit = () => {
    if (!mapForm.item_id || !selectedTypeId) {
      toast.error('품목을 선택해주세요.');
      return;
    }
    addMapping.mutate({
      treatment_type_id: selectedTypeId,
      item_id: mapForm.item_id,
      qty_per_day: mapForm.qty_per_day,
      qty_per_week: mapForm.qty_per_week,
    });
  };

  return (
    <div className="card">
      <h2 className="text-lg font-semibold mb-4">진료유형 물품 매핑</h2>

      {isLoading ? (
        <p className="text-gray-400 py-4">로딩 중...</p>
      ) : (
        <>
          <div className="flex items-center gap-3 mb-4">
            <select
              className="input w-60"
              value={selectedTypeId}
              onChange={(e) => setSelectedTypeId(e.target.value)}
            >
              <option value="">진료유형 선택</option>
              {treatmentTypes.map((t) => (
                <option key={t.id} value={t.id}>{t.name} {t.code && `(${t.code})`}</option>
              ))}
            </select>
            {selectedTypeId && (
              <button className="btn-primary text-sm" onClick={() => { setMapForm({ item_id: '', item_name: '', qty_per_day: 0, qty_per_week: 0 }); setModalOpen(true); }}>
                + 매핑 추가
              </button>
            )}
          </div>

          {selectedTypeId && (
            supplyMaps.length === 0 ? (
              <p className="text-gray-400 text-sm py-4">매핑된 물품이 없습니다.</p>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>품목</th>
                    <th>일당 수량</th>
                    <th>주당 수량</th>
                    <th className="w-16"></th>
                  </tr>
                </thead>
                <tbody>
                  {supplyMaps.map((m) => (
                    <tr key={m.id}>
                      <td className="text-sm">{m.item?.name ?? m.item_id}</td>
                      <td className="text-sm">{m.qty_per_day ?? '-'}</td>
                      <td className="text-sm">{m.qty_per_week ?? '-'}</td>
                      <td>
                        <button
                          className="text-red-500 hover:text-red-700 text-xs"
                          onClick={() => { if (window.confirm('삭제하시겠습니까?')) deleteMapping.mutate({ typeId: selectedTypeId, mapId: m.id }); }}
                        >
                          삭제
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
        </>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="물품 매핑 추가">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">품목 검색 *</label>
            {mapForm.item_id ? (
              <div className="flex items-center gap-2">
                <span className="text-sm">{mapForm.item_name}</span>
                <button className="text-xs text-red-500" onClick={() => setMapForm((p) => ({ ...p, item_id: '', item_name: '' }))}>변경</button>
              </div>
            ) : (
              <ItemSearchCombobox onSelect={(item) => setMapForm((p) => ({ ...p, item_id: item.id, item_name: item.name }))} />
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">일당 수량</label>
              <input type="number" className="input w-full" value={mapForm.qty_per_day} onChange={(e) => setMapForm((p) => ({ ...p, qty_per_day: Number(e.target.value) }))} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">주당 수량</label>
              <input type="number" className="input w-full" value={mapForm.qty_per_week} onChange={(e) => setMapForm((p) => ({ ...p, qty_per_week: Number(e.target.value) }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
            <button className="btn-secondary" onClick={() => setModalOpen(false)}>취소</button>
            <button className="btn-primary" onClick={handleAddSubmit} disabled={addMapping.isPending}>
              {addMapping.isPending ? '저장 중...' : '추가'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ════════════════════════════════════════════
   5. Rules Manual Execution
   ════════════════════════════════════════════ */
function RulesSection() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();

  const { data: rules = [], isLoading } = useQuery<RuleItem[]>({
    queryKey: ['system-rules'],
    queryFn: () => apiClient.get('/api/system/rules').then((r) => r.data),
  });

  const executeRule = useMutation({
    mutationFn: (ruleId: string) =>
      apiClient.post(`/api/system/rules/${ruleId}/execute`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-rules'] });
      toast.success('규칙이 실행되었습니다.');
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '규칙 실행 실패'),
  });

  /* Quick action buttons for known rule types */
  const quickRules = [
    { id: 'depletion', label: '소진예측 실행', icon: '📉' },
    { id: 'reorder', label: '발주제안 실행', icon: '📦' },
    { id: 'anomaly', label: '이상치 탐지 실행', icon: '🔍' },
  ];

  return (
    <div className="card">
      <h2 className="text-lg font-semibold mb-4">규칙 수동 실행</h2>

      {/* Quick actions */}
      <div className="flex gap-3 mb-6">
        {quickRules.map((qr) => {
          const matchedRule = rules.find((r) => r.name?.toLowerCase().includes(qr.id) || r.id === qr.id);
          return (
            <button
              key={qr.id}
              className="flex-1 p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors text-center border border-gray-200"
              onClick={() => {
                if (matchedRule) executeRule.mutate(matchedRule.id);
                else executeRule.mutate(qr.id);
              }}
              disabled={executeRule.isPending}
            >
              <div className="text-2xl mb-1">{qr.icon}</div>
              <div className="text-sm font-medium">{qr.label}</div>
            </button>
          );
        })}
      </div>

      {/* Full rule list */}
      {isLoading ? (
        <p className="text-gray-400 py-4">로딩 중...</p>
      ) : rules.length === 0 ? (
        <p className="text-gray-400 py-4">등록된 규칙이 없습니다.</p>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <div key={rule.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <div className="font-medium">{rule.display_name || rule.name}</div>
                <div className="text-sm text-gray-500">{rule.description}</div>
                {rule.last_run_at && (
                  <div className="text-xs text-gray-400 mt-1">
                    마지막 실행: {new Date(rule.last_run_at).toLocaleString('ko-KR')}
                  </div>
                )}
              </div>
              <button
                className="btn-primary text-sm"
                onClick={() => executeRule.mutate(rule.id)}
                disabled={executeRule.isPending}
              >
                {executeRule.isPending ? '실행 중...' : '실행'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
