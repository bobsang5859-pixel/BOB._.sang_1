import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useItem, useUpdateItem } from '../../hooks/useItems';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import type { Item, PriceHistory } from '../../types';

const categoryLabels: Record<string, string> = {
  MEDICAL_FIXED: '의료-고정',
  MEDICAL_ACT: '의료-활동',
  GENERAL_PATIENT: '일반-환자',
  GENERAL_STAFF: '일반-직원',
  GENERAL_MGMT: '일반-관리',
  GENERAL_SERVICE: '일반-서비스',
  OFFICE_SUPPLY: '사무-소모품',
  OFFICE_SEMI: '사무-반소모',
  EQUIP_MEDICAL: '비품-의료',
  EQUIP_AID: '비품-보조',
  EQUIP_FURNITURE: '비품-가구',
  EQUIP_APPLIANCE: '비품-가전',
  EQUIP_IT: '비품-IT',
  EQUIP_SAFETY: '비품-안전',
};

export default function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: item, isLoading, error } = useItem(id!);
  const updateItem = useUpdateItem();
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState<Partial<Item>>({});
  const [saveError, setSaveError] = useState('');

  const { data: priceHistory } = useQuery({
    queryKey: ['price-history', id],
    queryFn: () => apiClient.get(`/api/items/${id}/price-history`).then((r) => r.data),
    enabled: !!id,
  });

  const { data: vendorMappings } = useQuery({
    queryKey: ['item-vendors', id],
    queryFn: () => apiClient.get(`/api/items/${id}/vendors`).then((r) => r.data),
    enabled: !!id,
  });

  const handleEditToggle = () => {
    if (!editMode && item) {
      setForm({
        name: item.name,
        category: item.category,
        uom: item.uom,
        pack_size: item.pack_size,
        min_order_qty: item.min_order_qty,
        reorder_days_threshold: item.reorder_days_threshold,
        is_active: item.is_active,
      });
    }
    setSaveError('');
    setEditMode(!editMode);
  };

  const handleSave = async () => {
    setSaveError('');
    try {
      await updateItem.mutateAsync({ id: id!, data: form });
      setEditMode(false);
    } catch (err: any) {
      setSaveError(err.response?.data?.error || '저장에 실패했습니다.');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="card text-center py-12">
        <p className="text-red-600">품목 정보를 불러올 수 없습니다.</p>
        <button className="btn-secondary mt-4" onClick={() => navigate('/items')}>목록으로</button>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">{item.name}</h1>
          <p className="page-subtitle">{item.item_code}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={() => navigate('/items')}>목록</button>
          <button className={editMode ? 'btn-danger' : 'btn-primary'} onClick={handleEditToggle}>
            {editMode ? '취소' : '수정'}
          </button>
          {editMode && (
            <button className="btn-primary" onClick={handleSave} disabled={updateItem.isPending}>
              {updateItem.isPending ? '저장 중...' : '저장'}
            </button>
          )}
        </div>
      </div>

      {saveError && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {saveError}
        </div>
      )}

      {/* Item Info */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4">품목 정보</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-500 mb-1">품목코드</label>
            <div className="text-sm font-medium">{item.item_code}</div>
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">품명</label>
            {editMode ? (
              <input className="input" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            ) : (
              <div className="text-sm font-medium">{item.name}</div>
            )}
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">분류</label>
            {editMode ? (
              <select className="input" value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {Object.entries(categoryLabels).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            ) : (
              <div className="text-sm font-medium">{categoryLabels[item.category] || item.category}</div>
            )}
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">단위</label>
            {editMode ? (
              <input className="input" value={form.uom || ''} onChange={(e) => setForm({ ...form, uom: e.target.value })} />
            ) : (
              <div className="text-sm font-medium">{item.uom}</div>
            )}
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">포장단위</label>
            {editMode ? (
              <input type="number" className="input" value={form.pack_size ?? ''} onChange={(e) => setForm({ ...form, pack_size: Number(e.target.value) })} />
            ) : (
              <div className="text-sm font-medium">{item.pack_size}</div>
            )}
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">최소주문수량</label>
            {editMode ? (
              <input type="number" className="input" value={form.min_order_qty ?? ''} onChange={(e) => setForm({ ...form, min_order_qty: Number(e.target.value) })} />
            ) : (
              <div className="text-sm font-medium">{item.min_order_qty}</div>
            )}
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">재주문 기준일</label>
            {editMode ? (
              <input type="number" className="input" value={form.reorder_days_threshold ?? ''} onChange={(e) => setForm({ ...form, reorder_days_threshold: Number(e.target.value) })} />
            ) : (
              <div className="text-sm font-medium">{item.reorder_days_threshold}일</div>
            )}
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">상태</label>
            {editMode ? (
              <select className="input" value={form.is_active ? 'true' : 'false'} onChange={(e) => setForm({ ...form, is_active: e.target.value === 'true' })}>
                <option value="true">활성</option>
                <option value="false">비활성</option>
              </select>
            ) : (
              <span className={item.is_active ? 'badge-green' : 'badge-gray'}>
                {item.is_active ? '활성' : '비활성'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Price History */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4">단가 이력</h2>
        <table className="tbl">
          <thead>
            <tr>
              <th>업체</th>
              <th>단가</th>
              <th>통화</th>
              <th>적용시작</th>
              <th>적용종료</th>
              <th>출처</th>
            </tr>
          </thead>
          <tbody>
            {priceHistory && priceHistory.length > 0 ? (
              priceHistory.map((ph: PriceHistory) => (
                <tr key={ph.id}>
                  <td>{ph.vendor_id}</td>
                  <td className="text-right">{ph.price.toLocaleString()}</td>
                  <td>{ph.currency}</td>
                  <td>{new Date(ph.effective_from).toLocaleDateString('ko-KR')}</td>
                  <td>{ph.effective_to ? new Date(ph.effective_to).toLocaleDateString('ko-KR') : '-'}</td>
                  <td>{ph.source}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="text-center py-4 text-gray-400">단가 이력이 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Vendor Mappings */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">공급업체 매핑</h2>
        <table className="tbl">
          <thead>
            <tr>
              <th>업체코드</th>
              <th>업체명</th>
              <th>리드타임</th>
              <th>연락처</th>
            </tr>
          </thead>
          <tbody>
            {vendorMappings && vendorMappings.length > 0 ? (
              vendorMappings.map((v: any) => (
                <tr key={v.id}>
                  <td>{v.code}</td>
                  <td>{v.name}</td>
                  <td>{v.lead_time_days}일</td>
                  <td>{v.phone || '-'}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="text-center py-4 text-gray-400">연결된 공급업체가 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
