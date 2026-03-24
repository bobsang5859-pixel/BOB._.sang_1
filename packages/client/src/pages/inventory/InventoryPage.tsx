import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import DataTable from '../../components/DataTable';
import type { Inventory } from '../../types';

export default function InventoryPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const limit = 20;

  const { data, isLoading, error } = useQuery({
    queryKey: ['inventory', { page, limit, search, location_id: locationFilter || undefined }],
    queryFn: () =>
      apiClient.get('/api/inventory', {
        params: { page, limit, search: search || undefined, location_id: locationFilter || undefined },
      }).then((r) => r.data),
  });

  const { data: locations } = useQuery({
    queryKey: ['inventory-locations'],
    queryFn: () => apiClient.get('/api/inventory/locations').then((r) => r.data),
  });

  const { data: lowStock } = useQuery({
    queryKey: ['low-stock'],
    queryFn: () => apiClient.get('/api/inventory/low-stock').then((r) => r.data),
  });

  const columns = [
    {
      key: 'item_code',
      label: '품목코드',
      render: (inv: any) => inv.item?.item_code || '-',
      sortable: true,
    },
    {
      key: 'item_name',
      label: '품명',
      render: (inv: any) => inv.item?.name || '-',
      sortable: true,
    },
    {
      key: 'location',
      label: '위치',
      render: (inv: any) => inv.location?.name || inv.location_id,
    },
    {
      key: 'on_hand_qty',
      label: '현재고',
      sortable: true,
      render: (inv: Inventory) => (
        <span className={inv.on_hand_qty <= 10 ? 'text-red-600 font-bold' : ''}>
          {inv.on_hand_qty}
        </span>
      ),
    },
    {
      key: 'avg_unit_cost',
      label: '평균단가',
      render: (inv: Inventory) => `${Number(inv.avg_unit_cost).toLocaleString()}원`,
    },
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">재고 현황</h1>
        <p className="page-subtitle">품목별 재고량 및 위치</p>
      </div>

      {/* Low Stock Alert */}
      {lowStock && lowStock.length > 0 && (
        <div className="card mb-4 border-l-4 border-red-500 bg-red-50">
          <h3 className="text-sm font-semibold text-red-700 mb-2">
            재고 부족 품목: {lowStock.length}건
          </h3>
          <div className="flex flex-wrap gap-2">
            {lowStock.slice(0, 10).map((inv: any) => (
              <span key={inv.id} className="badge-red">
                {inv.item?.name || inv.item_id}: {inv.on_hand_qty}개
              </span>
            ))}
            {lowStock.length > 10 && (
              <span className="badge-gray">+{lowStock.length - 10}건</span>
            )}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="card mb-4 flex flex-wrap items-center gap-4">
        <input
          type="text"
          placeholder="품목명 또는 코드 검색..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="input max-w-sm"
        />
        <select
          value={locationFilter}
          onChange={(e) => { setLocationFilter(e.target.value); setPage(1); }}
          className="input max-w-xs"
        >
          <option value="">전체 위치</option>
          {locations?.map((loc: any) => (
            <option key={loc.id} value={loc.id}>{loc.name}</option>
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
          loading={isLoading}
        />
      </div>
    </div>
  );
}
