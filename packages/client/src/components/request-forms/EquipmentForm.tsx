import React, { useState, useCallback, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import type { Item } from '../../types';
import ItemCategoryPicker from '../ItemCategoryPicker';
import ItemListPanel from '../ItemListPanel';
import SelectedItemsPanel, { type SelectedItemEntry } from '../SelectedItemsPanel';
import type { RequestFormProps } from './RegularForm';

const EQUIPMENT_REQUEST_TYPES = [
  { value: 'OWN', label: '자체구매' },
  { value: 'RENTAL', label: '임대' },
  { value: 'REPAIR', label: '수리' },
  { value: 'DISPOSAL', label: '폐기' },
] as const;

const MAX_FILES = 3;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

interface EquipmentUnit {
  id: string;
  name: string;
  code?: string;
}

export default function EquipmentForm({
  items,
  onItemsChange,
  equipmentRequestType = 'OWN',
  onEquipmentRequestTypeChange,
  equipmentUnitIds = [],
  onEquipmentUnitIdsChange,
  attachmentUrls = [],
  onAttachmentUrlsChange,
}: RequestFormProps) {
  const user = useAuthStore((s) => s.user);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Custom item form state
  const [customName, setCustomName] = useState('');
  const [customSpec, setCustomSpec] = useState('');
  const [customLink, setCustomLink] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customNote, setCustomNote] = useState('');

  // Fetch equipment units for REPAIR type
  const { data: equipmentUnits } = useQuery({
    queryKey: ['equipment-units', user?.department_id],
    queryFn: () =>
      apiClient
        .get('/api/equipment', {
          params: { department_id: user?.department_id },
        })
        .then((r) => r.data?.items ?? r.data ?? []),
    enabled: equipmentRequestType === 'REPAIR' && !!user?.department_id,
  });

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

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadError('');

    const remainingSlots = MAX_FILES - attachmentUrls.length;
    if (remainingSlots <= 0) {
      setUploadError(`최대 ${MAX_FILES}개의 파일만 첨부할 수 있습니다.`);
      return;
    }

    const filesToUpload = Array.from(files).slice(0, remainingSlots);

    for (const file of filesToUpload) {
      if (file.size > MAX_FILE_SIZE) {
        setUploadError(`파일 "${file.name}"의 크기가 10MB를 초과합니다.`);
        continue;
      }

      setUploading(true);
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await apiClient.post('/api/ward-requests/upload-attachment', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const url = res.data?.url ?? res.data?.file_url ?? '';
        if (url) {
          onAttachmentUrlsChange?.([...attachmentUrls, url]);
        }
      } catch {
        setUploadError(`파일 "${file.name}" 업로드에 실패했습니다.`);
      } finally {
        setUploading(false);
      }
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveAttachment = (index: number) => {
    onAttachmentUrlsChange?.(attachmentUrls.filter((_, i) => i !== index));
  };

  const handleEquipmentUnitToggle = (unitId: string) => {
    const current = equipmentUnitIds ?? [];
    if (current.includes(unitId)) {
      onEquipmentUnitIdsChange?.(current.filter((id) => id !== unitId));
    } else {
      onEquipmentUnitIdsChange?.([...current, unitId]);
    }
  };

  const selectedItemIds = items.map((i) => i.item_id).filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-4">
      {/* Equipment request type */}
      <div className="bg-white border rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">비품 신청 유형</label>
        <div className="flex gap-2 flex-wrap">
          {EQUIPMENT_REQUEST_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => onEquipmentRequestTypeChange?.(t.value)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                equipmentRequestType === t.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Equipment unit selector for REPAIR */}
      {equipmentRequestType === 'REPAIR' && (
        <div className="bg-white border rounded-lg p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">수리 대상 비품</label>
          {!equipmentUnits || (equipmentUnits as EquipmentUnit[]).length === 0 ? (
            <p className="text-sm text-gray-400">등록된 비품이 없습니다.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
              {(equipmentUnits as EquipmentUnit[]).map((unit) => (
                <label
                  key={unit.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer ${
                    equipmentUnitIds.includes(unit.id)
                      ? 'bg-blue-50 border-blue-300'
                      : 'bg-white border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={equipmentUnitIds.includes(unit.id)}
                    onChange={() => handleEquipmentUnitToggle(unit.id)}
                    className="rounded border-gray-300"
                  />
                  <span>
                    {unit.name}
                    {unit.code && <span className="text-gray-400 ml-1">({unit.code})</span>}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Custom item entry */}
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

      {/* File upload */}
      <div className="bg-white border rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          첨부파일 ({attachmentUrls.length}/{MAX_FILES})
        </label>
        <div className="flex items-center gap-3 mb-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || attachmentUrls.length >= MAX_FILES}
            className="btn-secondary text-sm disabled:opacity-50"
          >
            {uploading ? '업로드 중...' : '파일 선택'}
          </button>
          <span className="text-xs text-gray-400">최대 10MB, {MAX_FILES}개까지</span>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileSelect}
            multiple
          />
        </div>
        {uploadError && (
          <p className="text-xs text-red-600 mb-2">{uploadError}</p>
        )}
        {attachmentUrls.length > 0 && (
          <ul className="space-y-1">
            {attachmentUrls.map((url, idx) => {
              const fileName = url.split('/').pop() ?? url;
              return (
                <li
                  key={idx}
                  className="flex items-center justify-between bg-gray-50 rounded px-3 py-1.5 text-sm"
                >
                  <span className="truncate text-gray-700">{fileName}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(idx)}
                    className="text-red-500 hover:text-red-700 text-xs ml-2 shrink-0"
                  >
                    삭제
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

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
