import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useItems } from '../../hooks/useItems';
import { apiClient } from '../../api/client';
import { itemsApi } from '../../api/endpoints/items';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import type { Item, Department } from '../../types';

const categoryLabels: Record<string, string> = {
  MEDICAL_FIXED: '의료고정재료',
  MEDICAL_ACT: '의료처치재료',
  GENERAL_PATIENT: '일반환자용',
  GENERAL_STAFF: '일반직원용',
  GENERAL_MGMT: '일반관리용',
  GENERAL_SERVICE: '일반서비스용',
  OFFICE_SUPPLY: '사무용품',
  OFFICE_SEMI: '준비품',
  EQUIP_MEDICAL: '의료장비',
  EQUIP_AID: '보조기구',
  EQUIP_FURNITURE: '가구',
  EQUIP_APPLIANCE: '가전',
  EQUIP_IT: 'IT장비',
  EQUIP_SAFETY: '안전장비',
};

type TabKey = 'items' | 'permissions';

export default function ItemListPage() {
  const navigate = useNavigate();
  const { toast, ToastContainer } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabKey>('items');

  // ─── 품목목록 state ───
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const limit = 20;

  const { data, isLoading, error } = useItems({
    page,
    limit,
    search,
    category: category || undefined,
  });

  // ─── Excel import modal state ───
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ─── 부서권한 state ───
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [permCategories, setPermCategories] = useState<string[]>([]);
  const [savingPerm, setSavingPerm] = useState(false);

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiClient.get<Department[]>('/api/departments').then((r) => r.data),
    enabled: activeTab === 'permissions',
  });

  const { data: permSetting } = useQuery({
    queryKey: ['dept-perm', selectedDeptId],
    queryFn: () =>
      apiClient
        .get<{ value: string }>(`/api/system/settings/DEPT_PERM_${selectedDeptId}`)
        .then((r) => {
          try {
            return JSON.parse(r.data.value) as string[];
          } catch {
            return [] as string[];
          }
        }),
    enabled: !!selectedDeptId,
    onSuccess: (cats: string[]) => {
      setPermCategories(cats);
    },
  } as any);

  // ─── Handlers ───

  const handleExcelExport = async () => {
    try {
      const res = await itemsApi.exportExcel();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `품목목록_${new Date().toISOString().slice(0, 10)}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('엑셀 파일이 다운로드되었습니다.');
    } catch {
      toast.error('엑셀 내보내기에 실패했습니다.');
    }
  };

  const handleImportOpen = () => {
    setImportFile(null);
    setImportResult(null);
    setImportOpen(true);
  };

  const handleImportExecute = async () => {
    if (!importFile) return;
    setImporting(true);
    try {
      const res = await itemsApi.importExcel(importFile);
      const count = (res.data as any)?.created ?? (res.data as any)?.count ?? 0;
      setImportResult(`신규 ${count}건 등록되었습니다`);
      toast.success(`신규 ${count}건 등록되었습니다`);
      queryClient.invalidateQueries({ queryKey: ['items'] });
    } catch {
      toast.error('엑셀 임포트에 실패했습니다.');
    } finally {
      setImporting(false);
    }
  };

  const handleDeptChange = (deptId: string) => {
    setSelectedDeptId(deptId);
    setPermCategories([]);
  };

  const handlePermCategoryToggle = (cat: string) => {
    setPermCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handlePermSave = async () => {
    if (!selectedDeptId) return;
    setSavingPerm(true);
    try {
      await apiClient.put('/api/system/settings', {
        key: `DEPT_PERM_${selectedDeptId}`,
        value: JSON.stringify(permCategories),
      });
      toast.success('부서 권한이 저장되었습니다.');
      queryClient.invalidateQueries({ queryKey: ['dept-perm', selectedDeptId] });
    } catch {
      toast.error('부서 권한 저장에 실패했습니다.');
    } finally {
      setSavingPerm(false);
    }
  };

  // ─── DataTable columns ───

  const columns = [
    { key: 'item_code', label: '코드', sortable: true },
    { key: 'name', label: '품명', sortable: true },
    {
      key: 'category',
      label: '분류',
      render: (item: Item) => categoryLabels[item.category] || item.category,
    },
    { key: 'uom', label: '단위' },
    {
      key: 'is_active',
      label: '상태',
      render: (item: Item) => (
        <span className={item.is_active ? 'badge-green' : 'badge-gray'}>
          {item.is_active ? '활성' : '비활성'}
        </span>
      ),
    },
  ];

  // ─── Tab header ───

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'items', label: '품목목록' },
    { key: 'permissions', label: '부서권한' },
  ];

  return (
    <div>
      <ToastContainer />

      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">품목 관리</h1>
          <p className="page-subtitle">소모품 및 비품 품목 목록</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-4">
        <nav className="flex gap-4" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`py-2 px-1 border-b-2 text-sm font-medium transition-colors ${
                activeTab === tab.key
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* ═══════════ 품목목록 탭 ═══════════ */}
      {activeTab === 'items' && (
        <>
          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <button className="btn-primary" onClick={() => navigate('/items/new')}>
              + 품목 추가
            </button>
            <button
              className="btn-outline"
              onClick={handleExcelExport}
            >
              엑셀 내보내기
            </button>
            <button
              className="btn-outline"
              onClick={handleImportOpen}
            >
              엑셀 임포트
            </button>
          </div>

          {/* Filters */}
          <div className="card mb-4 flex flex-wrap items-center gap-4">
            <input
              type="text"
              placeholder="품목명 또는 코드 검색..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input max-w-sm"
            />
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="input max-w-xs"
            >
              <option value="">전체 분류</option>
              {Object.entries(categoryLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              데이터를 불러오는 중 오류가 발생했습니다.
            </div>
          )}

          <div className="card">
            <DataTable
              columns={columns}
              data={data?.items || []}
              total={data?.total || 0}
              page={page}
              limit={limit}
              onPageChange={setPage}
              onRowClick={(item: Item) => navigate(`/items/${item.id}`)}
              loading={isLoading}
            />
          </div>

          {/* Excel Import Modal */}
          <Modal isOpen={importOpen} onClose={() => setImportOpen(false)} title="엑셀 임포트">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  파일 선택
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => {
                    setImportFile(e.target.files?.[0] || null);
                    setImportResult(null);
                  }}
                  className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
              </div>

              {importFile && (
                <div className="p-3 bg-gray-50 rounded-lg text-sm">
                  <p>
                    <span className="font-medium">파일명:</span> {importFile.name}
                  </p>
                  <p>
                    <span className="font-medium">크기:</span>{' '}
                    {(importFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              )}

              {importResult && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">
                  {importResult}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  className="btn-outline"
                  onClick={() => setImportOpen(false)}
                >
                  닫기
                </button>
                <button
                  className="btn-primary"
                  disabled={!importFile || importing}
                  onClick={handleImportExecute}
                >
                  {importing ? '처리 중...' : '임포트 실행'}
                </button>
              </div>
            </div>
          </Modal>
        </>
      )}

      {/* ═══════════ 부서권한 탭 ═══════════ */}
      {activeTab === 'permissions' && (
        <div className="card">
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-700">
            부서별 품목 접근 권한을 설정합니다. 신청 시 해당 부서에서 보이는 카테고리가
            제한됩니다.
          </div>

          {/* Department selector */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-1">부서 선택</label>
            <select
              value={selectedDeptId}
              onChange={(e) => handleDeptChange(e.target.value)}
              className="input max-w-xs"
            >
              <option value="">부서를 선택하세요</option>
              {(Array.isArray(departments) ? departments : []).map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          {selectedDeptId && (
            <>
              {/* Category checkboxes */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  허용 카테고리
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {Object.entries(categoryLabels).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-2 rounded border border-gray-200 hover:bg-gray-50 cursor-pointer text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={permCategories.includes(key)}
                        onChange={() => handlePermCategoryToggle(key)}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Save button */}
              <div className="flex justify-end">
                <button
                  className="btn-primary"
                  onClick={handlePermSave}
                  disabled={savingPerm}
                >
                  {savingPerm ? '저장 중...' : '저장'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
