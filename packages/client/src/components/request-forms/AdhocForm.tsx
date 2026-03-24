import React, { useState, useCallback } from 'react';
import type { Item } from '../../types';
import ItemCategoryPicker from '../ItemCategoryPicker';
import ItemListPanel from '../ItemListPanel';
import SelectedItemsPanel, { type SelectedItemEntry } from '../SelectedItemsPanel';
import type { RequestFormProps } from './RegularForm';

export default function AdhocForm({ items, onItemsChange }: RequestFormProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  // Custom item form state
  const [customName, setCustomName] = useState('');
  const [customSpec, setCustomSpec] = useState('');
  const [customLink, setCustomLink] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customNote, setCustomNote] = useState('');

  const handleSelectItem = useCallback(
    (item: Item) => {
      if (items.some((i) => i.item_id === item.id)) return;

      const entry: SelectedItemEntry = {
        item_id: item.id,
        item_name: item.name,
        item_code: item.item_code,
        uom: item.uom,
        requested_qty: 1,
        note: '',
      };

      onItemsChange([...items, entry]);
    },
    [items, onItemsChange],
  );

  const handleUpdateItem = useCallback(
    (index: number, updates: Partial<SelectedItemEntry>) => {
      const updated = [...items];
      updated[index] = { ...updated[index], ...updates };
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

  const handleAddCustomItem = () => {
    if (!customName.trim()) return;

    const entry: SelectedItemEntry = {
      item_id: null,
      item_name: customName.trim(),
      requested_qty: customQty,
      custom_name: customName.trim(),
      custom_spec: customSpec.trim() || undefined,
      custom_link: customLink.trim() || undefined,
      note: customNote.trim(),
    };

    onItemsChange([...items, entry]);
    resetCustomForm();
  };

  const resetCustomForm = () => {
    setCustomName('');
    setCustomSpec('');
    setCustomLink('');
    setCustomQty(1);
    setCustomNote('');
    setShowCustomForm(false);
  };

  const selectedItemIds = items.map((i) => i.item_id).filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-4">
      {/* Custom item inline form */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setShowCustomForm(!showCustomForm)}
          className="btn-secondary text-sm"
        >
          {showCustomForm ? '접기' : '+ 직접 입력'}
        </button>
      </div>

      {showCustomForm && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
          <h4 className="text-sm font-semibold text-gray-700 mb-3">직접 입력</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                품목명 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="input text-sm"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="품목명을 입력하세요"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">규격</label>
              <input
                type="text"
                className="input text-sm"
                value={customSpec}
                onChange={(e) => setCustomSpec(e.target.value)}
                placeholder="규격/사양"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">참고 링크</label>
              <input
                type="url"
                className="input text-sm"
                value={customLink}
                onChange={(e) => setCustomLink(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">수량</label>
              <input
                type="number"
                min={1}
                className="input text-sm"
                value={customQty}
                onChange={(e) => setCustomQty(Number(e.target.value))}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">비고</label>
              <input
                type="text"
                className="input text-sm"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="비고"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-3">
            <button type="button" onClick={resetCustomForm} className="btn-secondary text-sm">
              취소
            </button>
            <button
              type="button"
              onClick={handleAddCustomItem}
              disabled={!customName.trim()}
              className="btn-primary text-sm disabled:opacity-50"
            >
              추가
            </button>
          </div>
        </div>
      )}

      {/* 3-panel layout */}
      <div className="grid grid-cols-12 gap-4" style={{ minHeight: 480 }}>
        {/* Category Picker */}
        <div className="col-span-2 border rounded-lg overflow-y-auto bg-white">
          <ItemCategoryPicker
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
          />
        </div>

        {/* Item List */}
        <div className="col-span-4 border rounded-lg overflow-y-auto bg-white">
          <ItemListPanel
            category={selectedCategory}
            searchText={searchText}
            onSearchChange={setSearchText}
            onSelectItem={handleSelectItem}
            selectedItemIds={selectedItemIds}
          />
        </div>

        {/* Selected Items */}
        <div className="col-span-6 border rounded-lg overflow-y-auto bg-white">
          <SelectedItemsPanel
            items={items}
            onUpdateItem={handleUpdateItem}
            onRemoveItem={handleRemoveItem}
            showBaseline={false}
          />
        </div>
      </div>
    </div>
  );
}
