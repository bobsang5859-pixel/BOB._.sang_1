import React, { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import type { Item } from '../../types';
import ItemListPanel from '../ItemListPanel';
import SelectedItemsPanel, { type SelectedItemEntry } from '../SelectedItemsPanel';
import type { RequestFormProps } from './RegularForm';

export default function DiaperForm({ items, onItemsChange }: RequestFormProps) {
  const user = useAuthStore((s) => s.user);
  const [searchText, setSearchText] = useState('');

  const { data: summaryData } = useQuery({
    queryKey: ['stats-summary', user?.department_id],
    queryFn: () =>
      apiClient
        .get('/api/stats/summary', {
          params: { department_id: user?.department_id },
        })
        .then((r) => r.data),
    enabled: !!user?.department_id,
  });

  const patientCount: number = summaryData?.patient_count ?? 0;

  const fetchBaseline = useCallback(
    async (itemId: string): Promise<{ qty_per_patient: number }> => {
      const res = await apiClient.get('/api/baselines', {
        params: { item_id: itemId },
      });
      return res.data;
    },
    [],
  );

  const handleSelectItem = useCallback(
    async (item: Item) => {
      if (items.some((i) => i.item_id === item.id)) return;

      let baselineQty = 0;
      try {
        const baseline = await fetchBaseline(item.id);
        baselineQty = Math.ceil((baseline.qty_per_patient ?? 0) * patientCount);
      } catch {
        // baseline not available
      }

      const entry: SelectedItemEntry = {
        item_id: item.id,
        item_name: item.name,
        item_code: item.item_code,
        uom: item.uom,
        requested_qty: baselineQty || 1,
        baseline_qty: baselineQty,
        diff_pct: 0,
        note: '',
      };

      onItemsChange([...items, entry]);
    },
    [items, onItemsChange, fetchBaseline, patientCount],
  );

  const handleUpdateItem = useCallback(
    (index: number, updates: Partial<SelectedItemEntry>) => {
      const updated = [...items];
      const current = { ...updated[index], ...updates };

      if ('requested_qty' in updates && current.baseline_qty && current.baseline_qty > 0) {
        current.diff_pct = Math.round(
          ((current.requested_qty - current.baseline_qty) / current.baseline_qty) * 100,
        );
      }

      updated[index] = current;
      onItemsChange(updated);
    },
    [items, onItemsChange],
  );

  const handleRemoveItem = useCallback(
    (index: number) => {
      onItemsChange(items.filter((_, i) => i !== index));
    },
    [items, onItemsChange],
  );

  const selectedItemIds = items.map((i) => i.item_id).filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-4">
      {patientCount > 0 && (
        <div className="text-sm text-gray-600 bg-blue-50 border border-blue-200 rounded-lg px-4 py-2">
          현재 환자 수: <span className="font-semibold">{patientCount}</span>명
          {' | '}
          기저귀 케어 대상자 기반으로 자동 산출됩니다.
        </div>
      )}
      <div className="grid grid-cols-12 gap-4" style={{ minHeight: 480 }}>
        {/* Item List */}
        <div className="col-span-5 border rounded-lg overflow-y-auto bg-white">
          <ItemListPanel
            category={null}
            statsBucket="DIAPER_CARE"
            searchText={searchText}
            onSearchChange={setSearchText}
            onSelectItem={handleSelectItem}
            selectedItemIds={selectedItemIds}
          />
        </div>

        {/* Selected Items */}
        <div className="col-span-7 border rounded-lg overflow-y-auto bg-white">
          <SelectedItemsPanel
            items={items}
            onUpdateItem={handleUpdateItem}
            onRemoveItem={handleRemoveItem}
            showBaseline
          />
        </div>
      </div>
    </div>
  );
}
