import { useState, useMemo } from 'react';

// ── Category enum mapping ──
const CATEGORY_TREE: { group: string; items: { code: string; label: string }[] }[] = [
  {
    group: '의료소모품',
    items: [
      { code: 'MEDICAL_FIXED', label: '고정재료' },
      { code: 'MEDICAL_ACT', label: '처치재료' },
    ],
  },
  {
    group: '일반소모품',
    items: [
      { code: 'GENERAL_PATIENT', label: '환자용' },
      { code: 'GENERAL_STAFF', label: '직원용' },
      { code: 'GENERAL_MGMT', label: '관리용' },
      { code: 'GENERAL_SERVICE', label: '서비스용' },
    ],
  },
  {
    group: '사무용품',
    items: [
      { code: 'OFFICE_SUPPLY', label: '사무용품' },
      { code: 'OFFICE_SEMI', label: '준비품' },
    ],
  },
  {
    group: '비품',
    items: [
      { code: 'EQUIP_MEDICAL', label: '의료비품' },
      { code: 'EQUIP_AID', label: '보조기구' },
      { code: 'EQUIP_FURNITURE', label: '가구' },
      { code: 'EQUIP_APPLIANCE', label: '가전' },
      { code: 'EQUIP_IT', label: 'IT장비' },
      { code: 'EQUIP_SAFETY', label: '안전장비' },
    ],
  },
];

interface ItemCategoryPickerProps {
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  allowedCategories?: string[];
}

export default function ItemCategoryPicker({
  selectedCategory,
  onSelectCategory,
  allowedCategories,
}: ItemCategoryPickerProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Filter tree based on allowedCategories
  const visibleTree = useMemo(() => {
    if (!allowedCategories || allowedCategories.length === 0) {
      return CATEGORY_TREE;
    }
    const allowed = new Set(allowedCategories);
    return CATEGORY_TREE.map((group) => ({
      ...group,
      items: group.items.filter((item) => allowed.has(item.code)),
    })).filter((group) => group.items.length > 0);
  }, [allowedCategories]);

  const toggleGroup = (groupName: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  const handleCategoryClick = (code: string) => {
    if (selectedCategory === code) {
      onSelectCategory(null);
    } else {
      onSelectCategory(code);
    }
  };

  return (
    <div className="card h-full flex flex-col">
      <h3 className="text-sm font-semibold text-gray-700 mb-3">카테고리</h3>

      {/* "전체" option */}
      <button
        type="button"
        onClick={() => onSelectCategory(null)}
        className={`w-full text-left px-3 py-2 rounded text-sm mb-1 transition-colors ${
          selectedCategory === null
            ? 'bg-blue-100 text-blue-700 font-medium'
            : 'text-gray-600 hover:bg-gray-100'
        }`}
      >
        전체
      </button>

      {/* Category tree */}
      <div className="flex-1 overflow-y-auto">
        {visibleTree.map((group) => {
          const isCollapsed = !!collapsedGroups[group.group];
          return (
            <div key={group.group} className="mb-1">
              {/* Group header */}
              <button
                type="button"
                onClick={() => toggleGroup(group.group)}
                className="w-full flex items-center gap-1 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 rounded transition-colors"
              >
                <svg
                  className={`w-3.5 h-3.5 text-gray-400 transition-transform ${
                    isCollapsed ? '' : 'rotate-90'
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
                {group.group}
              </button>

              {/* Leaf items */}
              {!isCollapsed && (
                <div className="ml-4">
                  {group.items.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => handleCategoryClick(item.code)}
                      className={`w-full text-left px-3 py-1.5 rounded text-sm transition-colors ${
                        selectedCategory === item.code
                          ? 'bg-blue-500 text-white font-medium'
                          : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
