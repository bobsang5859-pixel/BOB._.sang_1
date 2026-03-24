import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import type { Department } from '../../types';

interface CalendarEvent {
  id: string;
  title: string;
  event_date: string;
  end_date?: string;
  color?: string;
  event_type?: string;
  start_time?: string;
  end_time?: string;
  department_id: string;
}

interface EventForm {
  title: string;
  event_date: string;
  end_date: string;
  color: string;
  event_type: string;
  start_time: string;
  end_time: string;
}

const emptyForm: EventForm = {
  title: '',
  event_date: '',
  end_date: '',
  color: '#3B82F6',
  event_type: '',
  start_time: '',
  end_time: '',
};

const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

const EVENT_COLORS: Record<string, string> = {
  '#3B82F6': 'bg-blue-500',
  '#EF4444': 'bg-red-500',
  '#10B981': 'bg-green-500',
  '#F59E0B': 'bg-yellow-500',
  '#8B5CF6': 'bg-purple-500',
  '#EC4899': 'bg-pink-500',
};

export default function CalendarTab() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();

  const now = new Date();
  const [departmentId, setDepartmentId] = useState('');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [form, setForm] = useState<EventForm>(emptyForm);

  /* ── Queries ── */
  const { data: departments = [] } = useQuery<Department[]>({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
  });

  const { data: events = [], isLoading } = useQuery<CalendarEvent[]>({
    queryKey: ['dept-calendar', departmentId, year, month],
    queryFn: () =>
      apiClient
        .get('/api/dept-calendar', { params: { department_id: departmentId || undefined, year, month } })
        .then((r) => r.data?.items ?? r.data ?? []),
    enabled: true,
  });

  /* ── Calendar Grid ── */
  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const daysInMonth = lastDay.getDate();
    // Monday = 0 adjustment (JS: 0=Sun, 1=Mon...)
    let startDow = firstDay.getDay() - 1;
    if (startDow < 0) startDow = 6;

    const cells: (number | null)[] = [];
    for (let i = 0; i < startDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [year, month]);

  const eventsByDay = useMemo(() => {
    const map: Record<number, CalendarEvent[]> = {};
    events.forEach((ev) => {
      const d = new Date(ev.event_date).getDate();
      if (!map[d]) map[d] = [];
      map[d].push(ev);
    });
    return map;
  }, [events]);

  /* ── Mutations ── */
  const createEvent = useMutation({
    mutationFn: (data: EventForm & { department_id: string }) =>
      apiClient.post('/api/dept-calendar', data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dept-calendar'] });
      toast.success('일정이 추가되었습니다.');
      closeModal();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '일정 추가 실패'),
  });

  const updateEvent = useMutation({
    mutationFn: ({ id, data }: { id: string; data: EventForm }) =>
      apiClient.put(`/api/dept-calendar/${id}`, data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dept-calendar'] });
      toast.success('일정이 수정되었습니다.');
      closeModal();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '일정 수정 실패'),
  });

  const deleteEvent = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/dept-calendar/${id}`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dept-calendar'] });
      toast.success('일정이 삭제되었습니다.');
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '일정 삭제 실패'),
  });

  /* ── Navigation ── */
  const prevMonth = () => {
    if (month === 1) { setYear(year - 1); setMonth(12); }
    else setMonth(month - 1);
    setSelectedDay(null);
  };

  const nextMonth = () => {
    if (month === 12) { setYear(year + 1); setMonth(1); }
    else setMonth(month + 1);
    setSelectedDay(null);
  };

  /* ── Modal ── */
  const openCreate = () => {
    setEditingEvent(null);
    const dateStr = selectedDay
      ? `${year}-${String(month).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`
      : '';
    setForm({ ...emptyForm, event_date: dateStr });
    setModalOpen(true);
  };

  const openEdit = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      event_date: ev.event_date?.slice(0, 10) ?? '',
      end_date: ev.end_date?.slice(0, 10) ?? '',
      color: ev.color ?? '#3B82F6',
      event_type: ev.event_type ?? '',
      start_time: ev.start_time ?? '',
      end_time: ev.end_time ?? '',
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingEvent(null);
    setForm(emptyForm);
  };

  const handleSubmit = () => {
    if (!form.title || !form.event_date) {
      toast.error('제목과 날짜를 입력해주세요.');
      return;
    }
    if (editingEvent) {
      updateEvent.mutate({ id: editingEvent.id, data: form });
    } else {
      createEvent.mutate({ ...form, department_id: departmentId });
    }
  };

  const handleDelete = (ev: CalendarEvent) => {
    if (!window.confirm(`"${ev.title}" 일정을 삭제하시겠습니까?`)) return;
    deleteEvent.mutate(ev.id);
  };

  /* ── Displayed events ── */
  const displayedEvents = selectedDay ? (eventsByDay[selectedDay] ?? []) : events;

  const isPending = createEvent.isPending || updateEvent.isPending;

  const getEventDotClass = (color?: string) => {
    if (color && EVENT_COLORS[color]) return EVENT_COLORS[color];
    return 'bg-blue-500';
  };

  return (
    <div>
      <ToastContainer />

      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <select
          className="input w-48"
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
        >
          <option value="">전체 부서</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <button className="btn-secondary text-sm px-3 py-1.5" onClick={prevMonth}>&lt;</button>
          <span className="text-lg font-semibold w-32 text-center">{year}년 {month}월</span>
          <button className="btn-secondary text-sm px-3 py-1.5" onClick={nextMonth}>&gt;</button>
        </div>

        <div className="flex-1" />
        <button className="btn-primary" onClick={openCreate}>+ 일정 추가</button>
      </div>

      {/* Calendar Grid */}
      <div className="card mb-4 p-0 overflow-hidden">
        <div className="grid grid-cols-7">
          {DAY_LABELS.map((label, i) => (
            <div
              key={label}
              className={`text-center py-2 text-xs font-semibold border-b border-gray-200 ${
                i === 5 ? 'text-blue-500' : i === 6 ? 'text-red-500' : 'text-gray-500'
              }`}
            >
              {label}
            </div>
          ))}
          {calendarDays.map((day, idx) => {
            const dayEvents = day ? (eventsByDay[day] ?? []) : [];
            const isSelected = day === selectedDay;
            const isToday =
              day === now.getDate() && month === now.getMonth() + 1 && year === now.getFullYear();

            return (
              <div
                key={idx}
                className={`min-h-[80px] border-b border-r border-gray-100 p-1 text-sm cursor-pointer transition-colors ${
                  day ? 'hover:bg-blue-50' : ''
                } ${isSelected ? 'bg-blue-50 ring-1 ring-blue-300' : ''}`}
                onClick={() => day && setSelectedDay(day === selectedDay ? null : day)}
              >
                {day && (
                  <>
                    <div
                      className={`text-xs mb-1 ${
                        isToday
                          ? 'bg-blue-600 text-white w-5 h-5 rounded-full flex items-center justify-center'
                          : 'text-gray-600'
                      }`}
                    >
                      {day}
                    </div>
                    <div className="flex flex-wrap gap-0.5">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <div
                          key={ev.id}
                          className={`w-2 h-2 rounded-full ${getEventDotClass(ev.color)}`}
                          title={ev.title}
                        />
                      ))}
                      {dayEvents.length > 3 && (
                        <span className="text-[10px] text-gray-400">+{dayEvents.length - 3}</span>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Event List */}
      <div className="card">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">
          {selectedDay ? `${month}월 ${selectedDay}일 일정` : `${month}월 전체 일정`}
          <span className="text-gray-400 font-normal ml-2">({displayedEvents.length}건)</span>
        </h3>
        {isLoading ? (
          <p className="text-gray-400 text-sm py-4">로딩 중...</p>
        ) : displayedEvents.length === 0 ? (
          <p className="text-gray-400 text-sm py-4">일정이 없습니다.</p>
        ) : (
          <div className="space-y-2">
            {displayedEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                onClick={() => openEdit(ev)}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-3 h-3 rounded-full shrink-0 ${getEventDotClass(ev.color)}`}
                  />
                  <div>
                    <div className="text-sm font-medium">{ev.title}</div>
                    <div className="text-xs text-gray-500">
                      {ev.event_date?.slice(0, 10)}
                      {ev.end_date && ev.end_date !== ev.event_date && ` ~ ${ev.end_date.slice(0, 10)}`}
                      {ev.start_time && ` ${ev.start_time}`}
                      {ev.end_time && ` - ${ev.end_time}`}
                      {ev.event_type && (
                        <span className="ml-2 badge-gray text-xs">{ev.event_type}</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  className="text-red-400 hover:text-red-600 text-xs shrink-0"
                  onClick={(e) => { e.stopPropagation(); handleDelete(ev); }}
                >
                  삭제
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      <Modal isOpen={modalOpen} onClose={closeModal} title={editingEvent ? '일정 수정' : '일정 추가'}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">제목 *</label>
            <input
              className="input w-full"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">시작일 *</label>
              <input
                type="date"
                className="input w-full"
                value={form.event_date}
                onChange={(e) => setForm((p) => ({ ...p, event_date: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">종료일</label>
              <input
                type="date"
                className="input w-full"
                value={form.end_date}
                onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">시작시간</label>
              <input
                type="time"
                className="input w-full"
                value={form.start_time}
                onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">종료시간</label>
              <input
                type="time"
                className="input w-full"
                value={form.end_time}
                onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">일정 유형</label>
              <input
                className="input w-full"
                placeholder="예: 회의, 교육"
                value={form.event_type}
                onChange={(e) => setForm((p) => ({ ...p, event_type: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">색상</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  className="w-8 h-8 rounded border border-gray-300 cursor-pointer"
                  value={form.color}
                  onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))}
                />
                <span className="text-xs text-gray-500">{form.color}</span>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
            <button className="btn-secondary" onClick={closeModal}>취소</button>
            <button className="btn-primary" onClick={handleSubmit} disabled={isPending}>
              {isPending ? '저장 중...' : editingEvent ? '수정' : '추가'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
