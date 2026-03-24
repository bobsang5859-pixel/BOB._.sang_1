import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import type { Item } from '../types/index';

interface ItemListPanelProps {
  category: string | null;
  statsBucket?: string;
  searchText: string;
  onSearchChange: (text: string) => void;
  onSelectItem: (item: Item) => void;
  selectedItemIds: string[];
}

export default function ItemListPanel({
  category,
  statsBucket,
  searchText,
  onSearchChange,
  onSelectItem,
  selectedItemIds,
}: ItemListPanelProps) {
  const selectedSet = new Set(selectedItemIds);

  const { data: items = [], isLoading } = useQuery<Item[]>({
    queryKey: ['items', category, statsBucket, searchText],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (statsBucket) params.set('stats_bucket', statsBucket);
      if (searchText) params.set('search', searchText);
      params.set('limit', '50');
      const { data } = await apiClient.get(`/api/items?${params.toString()}`);
      return data;
    },
  });

  return (
    <div className="card h-full flex flex-col">
      <h3 className="text-sm font-semibold text-gray-700 mb-3">품목 목록</h3>

      {/* Search input */}
      <div className="relative mb-3">
        <svg
          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <input
          type="text"
          value={searchText}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="품목코드 또는 품목명 검색..."
          className="input pl-10 w-full"
        />
      </div>

      {/* Item list */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <svg
              className="animate-spin h-6 w-6 text-blue-500"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span className="ml-2 text-sm text-gray-500">불러오는 중...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400">
            <svg className="w-10 h-10 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <span className="text-sm">검색 결과 없음</span>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {items.map((item) => {
              const isSelected = selectedSet.has(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isSelected) onSelectItem(item);
                    }}
                    disabled={isSelected}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors ${
                      isSelected
                        ? 'bg-gray-50 text-gray-400 cursor-default'
                        : 'hover:bg-blue-50 cursor-pointer'
                    }`}
                  >
                    {/* Check icon / empty circle */}
                    <span className="flex-shrink-0">
                      {isSelected ? (
                        <svg
                          className="w-5 h-5 text-green-500"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                            clipRule="evenodd"
                          />
                        </svg>
                      ) : (
                        <span className="block w-5 h-5 rounded-full border-2 border-gray-300" />
                      )}
                    </span>

                    {/* Item info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-gray-400">{item.item_code}</span>
                        <span className="text-sm font-medium text-gray-800 truncate">
                          {item.name}
                        </span>
                      </div>
                    </div>

                    {/* UOM badge */}
                    <span className="flex-shrink-0 text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                      {item.uom}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
