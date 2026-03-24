import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import type { Item } from '../types';

interface ItemWithStock extends Item {
  stock: number;
}

interface ItemSearchComboboxProps {
  onSelect: (item: ItemWithStock) => void;
  departmentId?: string;
}

export default function ItemSearchCombobox({ onSelect, departmentId }: ItemSearchComboboxProps) {
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const debouncedSearch = useDebounce(search, 300);

  const { data: items, isLoading } = useQuery({
    queryKey: ['item-search', debouncedSearch],
    queryFn: () =>
      apiClient
        .get('/api/items', { params: { search: debouncedSearch, limit: 10 } })
        .then((r) => r.data?.items || r.data || []),
    enabled: debouncedSearch.length >= 1,
  });

  const { data: stockMap } = useQuery({
    queryKey: ['item-stock', debouncedSearch, departmentId],
    queryFn: async () => {
      if (!items || items.length === 0) return {};
      const map: Record<string, number> = {};
      await Promise.all(
        items.map(async (item: Item) => {
          try {
            const res = await apiClient.get('/api/inventory', {
              params: { item_id: item.id, department_id: departmentId },
            });
            const inv = res.data?.items?.[0] || res.data?.[0];
            map[item.id] = inv?.on_hand_qty ?? 0;
          } catch {
            map[item.id] = -1;
          }
        }),
      );
      return map;
    },
    enabled: !!items && items.length > 0,
  });

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = useCallback(
    (item: Item) => {
      const stock = stockMap?.[item.id] ?? 0;
      onSelect({ ...item, stock });
      setSearch('');
      setIsOpen(false);
      inputRef.current?.blur();
    },
    [onSelect, stockMap],
  );

  const getStockDisplay = (itemId: string) => {
    if (!stockMap) return '재고 확인 중...';
    const qty = stockMap[itemId];
    if (qty === undefined) return '재고 확인 중...';
    if (qty === -1) return '재고 확인 실패';
    return `재고: ${qty}개`;
  };

  return (
    <div ref={wrapperRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        className="input w-full"
        placeholder="품목명 또는 코드를 검색하세요"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => {
          if (search.length >= 1) setIsOpen(true);
        }}
      />
      {isOpen && debouncedSearch.length >= 1 && (
        <div className="absolute z-40 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {isLoading && (
            <div className="px-4 py-3 text-sm text-gray-400">검색 중...</div>
          )}
          {!isLoading && (!items || items.length === 0) && (
            <div className="px-4 py-3 text-sm text-gray-400">검색 결과가 없습니다.</div>
          )}
          {items?.map((item: Item) => (
            <button
              key={item.id}
              type="button"
              className="w-full text-left px-4 py-2.5 hover:bg-blue-50 transition-colors border-b border-gray-100 last:border-b-0"
              onClick={() => handleSelect(item)}
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-medium text-gray-900">{item.name}</span>
                  <span className="text-xs text-gray-500 ml-2">({item.uom})</span>
                </div>
                <span className="text-xs text-gray-500">{getStockDisplay(item.id)}</span>
              </div>
              <div className="text-xs text-gray-400 mt-0.5">{item.item_code}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function useDebounce(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
