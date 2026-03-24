import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';

interface DiseaseCode {
  id: string;
  code: string;
  name: string;
  code_type: string;
  is_active: boolean;
}

const codeTypeLabels: Record<string, string> = {
  V: 'V코드',
  ICD: 'ICD',
  KCD: 'KCD',
};

export default function DiseaseCodeTab() {
  const queryClient = useQueryClient();
  const { toast, ToastContainer } = useToast();
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    code_type: 'V',
  });

  // Fetch disease codes
  const { data: diseaseCodes, isLoading } = useQuery<DiseaseCode[]>({
    queryKey: ['disease-codes'],
    queryFn: () => apiClient.get('/api/patients/disease-codes').then((r) => r.data),
  });

  // Filtered list
  const filteredCodes = useMemo(() => {
    if (!diseaseCodes) return [];
    if (!search.trim()) return diseaseCodes;
    const q = search.toLowerCase();
    return diseaseCodes.filter(
      (dc) =>
        dc.code.toLowerCase().includes(q) ||
        dc.name.toLowerCase().includes(q),
    );
  }, [diseaseCodes, search]);

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: { code: string; name: string; code_type: string }) =>
      apiClient.post('/api/patients/disease-codes', data).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['disease-codes'] });
      setShowCreateModal(false);
      setForm({ code: '', name: '', code_type: 'V' });
      toast.success('V코드가 등록되었습니다.');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || '등록에 실패했습니다.');
    },
  });

  const handleSubmit = () => {
    if (!form.code.trim() || !form.name.trim()) {
      toast.error('코드와 질병명을 입력해주세요.');
      return;
    }
    createMutation.mutate(form);
  };

  const columns = [
    { key: 'code', label: '코드', sortable: true },
    { key: 'name', label: '질병명', sortable: true },
    {
      key: 'code_type',
      label: '유형',
      render: (dc: DiseaseCode) => (
        <span className="text-xs px-2 py-0.5 bg-purple-50 text-purple-700 rounded">
          {codeTypeLabels[dc.code_type] || dc.code_type}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: '상태',
      render: (dc: DiseaseCode) => (
        <span
          className={`text-xs px-2 py-0.5 rounded ${
            dc.is_active
              ? 'bg-green-50 text-green-700'
              : 'bg-gray-100 text-gray-500'
          }`}
        >
          {dc.is_active ? '활성' : '비활성'}
        </span>
      ),
    },
  ];

  return (
    <div>
      <ToastContainer />

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="card flex-1 mr-4">
          <input
            type="text"
            placeholder="코드 또는 질병명 검색..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input max-w-sm"
          />
        </div>
        <button
          className="btn-primary whitespace-nowrap"
          onClick={() => setShowCreateModal(true)}
        >
          V코드 등록
        </button>
      </div>

      {/* Table */}
      <div className="card">
        <DataTable
          columns={columns}
          data={filteredCodes}
          loading={isLoading}
          emptyMessage="등록된 질병코드가 없습니다."
        />
      </div>

      {/* Create Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="V코드 등록"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">코드</label>
            <input
              className="input"
              placeholder="예: V01.0"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">질병명</label>
            <input
              className="input"
              placeholder="질병명을 입력하세요"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">유형</label>
            <select
              className="input"
              value={form.code_type}
              onChange={(e) => setForm({ ...form, code_type: e.target.value })}
            >
              <option value="V">V코드</option>
              <option value="ICD">ICD</option>
              <option value="KCD">KCD</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>
              취소
            </button>
            <button
              className="btn-primary"
              onClick={handleSubmit}
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? '등록 중...' : '등록'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
