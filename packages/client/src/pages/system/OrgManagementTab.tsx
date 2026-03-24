import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import type { Department } from '../../types';

interface DeptForm {
  code: string;
  name: string;
  parent_id: string;
  module_id: string;
}

const emptyForm: DeptForm = { code: '', name: '', parent_id: '', module_id: '' };

/* ── Recursive Tree Node ── */
function TreeNode({
  dept,
  level,
  selectedId,
  onSelect,
}: {
  dept: Department;
  level: number;
  selectedId: string | null;
  onSelect: (d: Department) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = dept.children && dept.children.length > 0;

  return (
    <div>
      <div
        className={`flex items-center gap-1 px-2 py-1.5 rounded cursor-pointer text-sm transition-colors ${
          selectedId === dept.id ? 'bg-blue-100 text-blue-800 font-medium' : 'hover:bg-gray-100'
        }`}
        style={{ paddingLeft: `${level * 16 + 8}px` }}
        onClick={() => onSelect(dept)}
      >
        {hasChildren ? (
          <button
            className="w-4 h-4 flex items-center justify-center text-gray-400 hover:text-gray-600"
            onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          >
            {expanded ? '▾' : '▸'}
          </button>
        ) : (
          <span className="w-4" />
        )}
        <span className={!dept.is_active ? 'text-gray-400 line-through' : ''}>{dept.name}</span>
        <span className="text-xs text-gray-400 ml-1">({dept.code})</span>
      </div>
      {expanded && hasChildren && dept.children!.map((child) => (
        <TreeNode key={child.id} dept={child} level={level + 1} selectedId={selectedId} onSelect={onSelect} />
      ))}
    </div>
  );
}

export default function OrgManagementTab() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();

  const [selectedDept, setSelectedDept] = useState<Department | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [form, setForm] = useState<DeptForm>(emptyForm);

  /* ── Query ── */
  const { data: departments = [], isLoading } = useQuery<Department[]>({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
  });

  /* Build tree from flat list */
  const tree = useMemo(() => {
    const map = new Map<string, Department>();
    const roots: Department[] = [];

    // First check if already tree-structured
    const hasChildren = departments.some((d) => d.children && d.children.length > 0);
    if (hasChildren) return departments.filter((d) => !d.parent_id);

    departments.forEach((d) => map.set(d.id, { ...d, children: [] }));
    departments.forEach((d) => {
      const node = map.get(d.id)!;
      if (d.parent_id && map.has(d.parent_id)) {
        map.get(d.parent_id)!.children!.push(node);
      } else {
        roots.push(node);
      }
    });
    return roots;
  }, [departments]);

  /* ── Mutations ── */
  const createDept = useMutation({
    mutationFn: (data: DeptForm) =>
      apiClient.post('/api/departments', {
        ...data,
        parent_id: data.parent_id || null,
        module_id: data.module_id || null,
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      toast.success('부서가 추가되었습니다.');
      closeModal();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '부서 추가 실패'),
  });

  const updateDept = useMutation({
    mutationFn: ({ id, data }: { id: string; data: DeptForm }) =>
      apiClient.put(`/api/departments/${id}`, {
        ...data,
        parent_id: data.parent_id || null,
        module_id: data.module_id || null,
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      toast.success('부서가 수정되었습니다.');
      closeModal();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '부서 수정 실패'),
  });

  const deleteDept = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/departments/${id}`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      toast.success('부서가 삭제되었습니다.');
      setSelectedDept(null);
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '부서 삭제 실패'),
  });

  /* ── Helpers ── */
  const openCreate = () => {
    setEditingDept(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = () => {
    if (!selectedDept) return;
    setEditingDept(selectedDept);
    setForm({
      code: selectedDept.code,
      name: selectedDept.name,
      parent_id: selectedDept.parent_id ?? '',
      module_id: selectedDept.module_id ?? '',
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingDept(null);
    setForm(emptyForm);
  };

  const handleSubmit = () => {
    if (!form.code || !form.name) {
      toast.error('코드와 이름을 입력해주세요.');
      return;
    }
    if (editingDept) {
      updateDept.mutate({ id: editingDept.id, data: form });
    } else {
      createDept.mutate(form);
    }
  };

  const handleDelete = () => {
    if (!selectedDept) return;
    if (!window.confirm(`"${selectedDept.name}" 부서를 삭제하시겠습니까?`)) return;
    deleteDept.mutate(selectedDept.id);
  };

  const flatDepts = departments;

  const isPending = createDept.isPending || updateDept.isPending;

  return (
    <div>
      <ToastContainer />

      <div className="flex gap-4" style={{ minHeight: '500px' }}>
        {/* Left Panel: Tree */}
        <div className="w-80 shrink-0 border border-gray-200 rounded-lg bg-white">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700">조직도</h3>
            <button className="btn-primary text-xs py-1 px-2" onClick={openCreate}>
              + 부서 추가
            </button>
          </div>
          <div className="p-2 overflow-y-auto max-h-[500px]">
            {isLoading ? (
              <p className="text-sm text-gray-400 p-4">로딩 중...</p>
            ) : tree.length === 0 ? (
              <p className="text-sm text-gray-400 p-4">부서가 없습니다.</p>
            ) : (
              tree.map((dept) => (
                <TreeNode
                  key={dept.id}
                  dept={dept}
                  level={0}
                  selectedId={selectedDept?.id ?? null}
                  onSelect={setSelectedDept}
                />
              ))
            )}
          </div>
        </div>

        {/* Right Panel: Detail */}
        <div className="flex-1 border border-gray-200 rounded-lg bg-white">
          {selectedDept ? (
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold">{selectedDept.name}</h3>
                <div className="flex gap-2">
                  <button className="btn-secondary text-sm" onClick={openEdit}>편집</button>
                  <button
                    className="text-sm px-3 py-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors"
                    onClick={handleDelete}
                    disabled={deleteDept.isPending}
                  >
                    삭제
                  </button>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-gray-500">코드</dt>
                  <dd className="text-sm font-mono mt-1">{selectedDept.code}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">부서명</dt>
                  <dd className="text-sm mt-1">{selectedDept.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">상위부서</dt>
                  <dd className="text-sm mt-1">
                    {selectedDept.parent_id
                      ? flatDepts.find((d) => d.id === selectedDept.parent_id)?.name ?? selectedDept.parent_id
                      : '(최상위)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">모듈 ID</dt>
                  <dd className="text-sm font-mono mt-1">{selectedDept.module_id || '-'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">상태</dt>
                  <dd className="mt-1">
                    <span className={selectedDept.is_active ? 'badge-green' : 'badge-gray'}>
                      {selectedDept.is_active ? '활성' : '비활성'}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-gray-400 text-sm">
              좌측에서 부서를 선택하세요.
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      <Modal isOpen={modalOpen} onClose={closeModal} title={editingDept ? '부서 수정' : '부서 추가'}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">코드 *</label>
            <input
              className="input w-full"
              value={form.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">부서명 *</label>
            <input
              className="input w-full"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">상위부서</label>
            <select
              className="input w-full"
              value={form.parent_id}
              onChange={(e) => setForm((p) => ({ ...p, parent_id: e.target.value }))}
            >
              <option value="">(최상위)</option>
              {flatDepts
                .filter((d) => d.id !== editingDept?.id)
                .map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">모듈 ID</label>
            <input
              className="input w-full"
              value={form.module_id}
              onChange={(e) => setForm((p) => ({ ...p, module_id: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
            <button className="btn-secondary" onClick={closeModal}>취소</button>
            <button className="btn-primary" onClick={handleSubmit} disabled={isPending}>
              {isPending ? '저장 중...' : editingDept ? '수정' : '추가'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
