import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable, { Column } from '../../components/DataTable';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import type { Department } from '../../types';

/* ── Permission Groups ── */
const PERMISSION_GROUPS: { label: string; perms: string[] }[] = [
  { label: '총무전산', perms: ['AUDIT_VIEW', 'USER_MANAGE', 'SYSTEM_ADMIN'] },
  { label: '기초등록', perms: ['MASTER_WRITE', 'BASELINE_WRITE'] },
  { label: '구매업무', perms: ['APPROVAL_DECIDE', 'PO_CREATE', 'PO_SEND', 'STOCK_IN_EXECUTE', 'STOCK_OUT_EXECUTE'] },
  { label: '재고/통계', perms: ['INVENTORY_VIEW', 'INVENTORY_WRITE', 'ACCOUNTING_VIEW', 'STATS_WRITE'] },
  { label: '물품신청', perms: ['WARD_REQUEST_CREATE', 'WARD_REQUEST_VIEW_ALL', 'PATIENT_MANAGE', 'REPAIR_MANAGE'] },
  { label: '알림', perms: ['ALERT_VIEW', 'ALERT_MANAGE'] },
];

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  department_id: string;
  department?: { name: string };
  is_active: boolean;
  last_login_at?: string;
  roles?: { role: { id: string; name: string } }[];
  direct_permissions?: string[];
}

interface UserForm {
  username: string;
  display_name: string;
  password: string;
  department_id: string;
  role_id: string;
  direct_permissions: string[];
}

const emptyForm: UserForm = {
  username: '',
  display_name: '',
  password: '',
  department_id: '',
  role_id: '',
  direct_permissions: [],
};

export default function UserManagementTab() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>('');
  const [page, setPage] = useState(1);
  const limit = 20;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);

  /* ── Queries ── */
  const { data: usersData, isLoading } = useQuery({
    queryKey: ['users', search, deptFilter, statusFilter, page],
    queryFn: () =>
      apiClient
        .get('/api/users', {
          params: {
            search: search || undefined,
            department_id: deptFilter || undefined,
            is_active: statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : undefined,
            page,
            limit,
          },
        })
        .then((r) => r.data),
  });

  const users: UserRow[] = usersData?.items ?? usersData ?? [];
  const total: number = usersData?.total ?? users.length;

  const { data: departments = [] } = useQuery<Department[]>({
    queryKey: ['departments'],
    queryFn: () => apiClient.get('/api/departments').then((r) => r.data),
  });

  const { data: roles = [] } = useQuery<{ id: string; name: string }[]>({
    queryKey: ['system-roles'],
    queryFn: () => apiClient.get('/api/system/roles').then((r) => r.data),
  });

  /* ── Mutations ── */
  const createUser = useMutation({
    mutationFn: async (f: UserForm) => {
      const res = await apiClient.post('/api/users', {
        username: f.username,
        display_name: f.display_name,
        password: f.password,
        department_id: f.department_id,
      });
      const userId = res.data.id;
      if (f.role_id) {
        await apiClient.put(`/api/users/${userId}/roles`, { role_ids: [f.role_id] });
      }
      if (f.direct_permissions.length > 0) {
        await apiClient.put(`/api/users/${userId}`, { direct_permissions: f.direct_permissions });
      }
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success('사용자가 추가되었습니다.');
      closeModal();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '사용자 추가 실패'),
  });

  const updateUser = useMutation({
    mutationFn: async ({ id, f }: { id: string; f: UserForm }) => {
      const payload: any = {
        display_name: f.display_name,
        department_id: f.department_id,
        direct_permissions: f.direct_permissions,
      };
      if (f.password) payload.password = f.password;
      await apiClient.put(`/api/users/${id}`, payload);
      if (f.role_id) {
        await apiClient.put(`/api/users/${id}/roles`, { role_ids: [f.role_id] });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success('사용자 정보가 수정되었습니다.');
      closeModal();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || '사용자 수정 실패'),
  });

  /* ── Helpers ── */
  const openCreate = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (user: UserRow) => {
    setEditingUser(user);
    setForm({
      username: user.username,
      display_name: user.display_name,
      password: '',
      department_id: user.department_id,
      role_id: user.roles?.[0]?.role?.id ?? '',
      direct_permissions: user.direct_permissions ?? [],
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingUser(null);
    setForm(emptyForm);
  };

  const togglePerm = (perm: string) => {
    setForm((prev) => ({
      ...prev,
      direct_permissions: prev.direct_permissions.includes(perm)
        ? prev.direct_permissions.filter((p) => p !== perm)
        : [...prev.direct_permissions, perm],
    }));
  };

  const handleSubmit = () => {
    if (!form.username || !form.display_name || !form.department_id) {
      toast.error('필수 필드를 입력해주세요.');
      return;
    }
    if (!editingUser && !form.password) {
      toast.error('비밀번호를 입력해주세요.');
      return;
    }
    if (editingUser) {
      updateUser.mutate({ id: editingUser.id, f: form });
    } else {
      createUser.mutate(form);
    }
  };

  const deptMap = useMemo(() => {
    const m: Record<string, string> = {};
    departments.forEach((d) => (m[d.id] = d.name));
    return m;
  }, [departments]);

  /* ── Columns ── */
  const columns: Column<UserRow>[] = [
    { key: 'username', label: '아이디' },
    { key: 'display_name', label: '이름' },
    {
      key: 'department_id',
      label: '부서',
      render: (u) => u.department?.name ?? deptMap[u.department_id] ?? '-',
    },
    {
      key: 'role',
      label: '역할',
      render: (u) => u.roles?.map((r) => r.role.name).join(', ') || '-',
    },
    {
      key: 'is_active',
      label: '상태',
      render: (u) => (
        <span className={u.is_active ? 'badge-green' : 'badge-gray'}>
          {u.is_active ? '활성' : '비활성'}
        </span>
      ),
    },
    {
      key: 'last_login_at',
      label: '최근로그인',
      render: (u) =>
        u.last_login_at ? new Date(u.last_login_at).toLocaleString('ko-KR') : '-',
    },
  ];

  const isPending = createUser.isPending || updateUser.isPending;

  return (
    <div>
      <ToastContainer />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          className="input w-60"
          placeholder="아이디 또는 이름 검색"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
        <select
          className="input w-40"
          value={deptFilter}
          onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}
        >
          <option value="">전체 부서</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select
          className="input w-32"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value as any); setPage(1); }}
        >
          <option value="">전체 상태</option>
          <option value="active">활성</option>
          <option value="inactive">비활성</option>
        </select>
        <div className="flex-1" />
        <button className="btn-primary" onClick={openCreate}>
          + 사용자 추가
        </button>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={users}
        loading={isLoading}
        total={total}
        page={page}
        limit={limit}
        onPageChange={setPage}
        onRowClick={openEdit}
        emptyMessage="사용자가 없습니다."
      />

      {/* Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingUser ? '사용자 수정' : '사용자 추가'}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">아이디 *</label>
              <input
                className="input w-full"
                value={form.username}
                onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                disabled={!!editingUser}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">이름 *</label>
              <input
                className="input w-full"
                value={form.display_name}
                onChange={(e) => setForm((p) => ({ ...p, display_name: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                비밀번호 {editingUser ? '(변경시 입력)' : '*'}
              </label>
              <input
                className="input w-full"
                type="password"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">부서 *</label>
              <select
                className="input w-full"
                value={form.department_id}
                onChange={(e) => setForm((p) => ({ ...p, department_id: e.target.value }))}
              >
                <option value="">선택</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">역할</label>
              <select
                className="input w-full"
                value={form.role_id}
                onChange={(e) => setForm((p) => ({ ...p, role_id: e.target.value }))}
              >
                <option value="">선택</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Permission Checkboxes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">직접 권한</label>
            <div className="space-y-3 max-h-60 overflow-y-auto border border-gray-200 rounded-lg p-3">
              {PERMISSION_GROUPS.map((group) => (
                <div key={group.label}>
                  <div className="text-xs font-semibold text-gray-500 mb-1">{group.label}</div>
                  <div className="flex flex-wrap gap-2">
                    {group.perms.map((perm) => (
                      <label key={perm} className="flex items-center gap-1.5 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          className="rounded border-gray-300"
                          checked={form.direct_permissions.includes(perm)}
                          onChange={() => togglePerm(perm)}
                        />
                        <span>{perm}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
            <button className="btn-secondary" onClick={closeModal}>취소</button>
            <button className="btn-primary" onClick={handleSubmit} disabled={isPending}>
              {isPending ? '저장 중...' : editingUser ? '수정' : '추가'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
