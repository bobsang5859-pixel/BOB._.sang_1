interface SelectedItemEntry {
  item_id: string | null;
  item_name: string;
  item_code?: string;
  uom?: string;
  requested_qty: number;
  baseline_qty?: number;
  diff_pct?: number;
  custom_name?: string;
  custom_spec?: string;
  custom_link?: string;
  note: string;
}

interface SelectedItemsPanelProps {
  items: SelectedItemEntry[];
  onUpdateItem: (index: number, updates: Partial<SelectedItemEntry>) => void;
  onRemoveItem: (index: number) => void;
  showBaseline?: boolean;
}

function getDiffColor(diffPct: number | undefined): string {
  if (diffPct == null) return 'text-gray-400';
  if (diffPct <= 0) return 'text-green-600';
  if (diffPct <= 30) return 'text-yellow-600';
  return 'text-red-600';
}

function getDiffBg(diffPct: number | undefined): string {
  if (diffPct == null) return '';
  if (diffPct <= 0) return 'bg-green-50';
  if (diffPct <= 30) return 'bg-yellow-50';
  return 'bg-red-50';
}

function formatDiffPct(diffPct: number | undefined): string {
  if (diffPct == null) return '-';
  const sign = diffPct > 0 ? '+' : '';
  return `${sign}${diffPct.toFixed(0)}%`;
}

export default function SelectedItemsPanel({
  items,
  onUpdateItem,
  onRemoveItem,
  showBaseline = false,
}: SelectedItemsPanelProps) {
  if (items.length === 0) {
    return (
      <div className="card h-full flex flex-col">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">선택된 품목</h3>
        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 py-12">
          <svg
            className="w-12 h-12 mb-3"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
            />
          </svg>
          <span className="text-sm">품목을 선택해주세요</span>
        </div>
      </div>
    );
  }

  return (
    <div className="card h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-700">
          선택된 품목
          <span className="ml-1.5 text-xs font-normal text-gray-400">({items.length})</span>
        </h3>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="tbl w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
              <th className="pb-2 pr-2 font-medium">품목명</th>
              <th className="pb-2 pr-2 font-medium w-16">단위</th>
              {showBaseline && (
                <>
                  <th className="pb-2 pr-2 font-medium w-20 text-right">기준선</th>
                  <th className="pb-2 pr-2 font-medium w-16 text-right">차이%</th>
                </>
              )}
              <th className="pb-2 pr-2 font-medium w-24 text-right">수량</th>
              <th className="pb-2 pr-2 font-medium">비고</th>
              <th className="pb-2 font-medium w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((entry, index) => {
              const isCustom = entry.item_id === null;
              return (
                <tr key={`${entry.item_id ?? 'custom'}-${index}`} className="align-top">
                  {/* Item name */}
                  <td className="py-2 pr-2">
                    <div className="flex items-center gap-1.5">
                      {isCustom && <span title="직접 입력 품목">&#x1F4DD;</span>}
                      <div className="min-w-0">
                        <div className="font-medium text-gray-800 truncate">
                          {isCustom ? entry.custom_name || '(직접 입력)' : entry.item_name}
                        </div>
                        {entry.item_code && (
                          <div className="text-xs text-gray-400 font-mono">{entry.item_code}</div>
                        )}
                        {isCustom && entry.custom_spec && (
                          <div className="text-xs text-gray-400">{entry.custom_spec}</div>
                        )}
                        {isCustom && entry.custom_link && (
                          <a
                            href={entry.custom_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-blue-500 hover:underline truncate block"
                          >
                            {entry.custom_link}
                          </a>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* UOM */}
                  <td className="py-2 pr-2 text-gray-500">{entry.uom ?? '-'}</td>

                  {/* Baseline columns */}
                  {showBaseline && (
                    <>
                      <td className="py-2 pr-2 text-right text-gray-500">
                        {entry.baseline_qty != null ? entry.baseline_qty : '-'}
                      </td>
                      <td className={`py-2 pr-2 text-right font-medium ${getDiffColor(entry.diff_pct)} ${getDiffBg(entry.diff_pct)} rounded`}>
                        {formatDiffPct(entry.diff_pct)}
                      </td>
                    </>
                  )}

                  {/* Quantity input */}
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={entry.requested_qty}
                      onChange={(e) =>
                        onUpdateItem(index, {
                          requested_qty: Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      className="input w-full text-right"
                    />
                  </td>

                  {/* Note input */}
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      value={entry.note}
                      onChange={(e) => onUpdateItem(index, { note: e.target.value })}
                      placeholder="메모"
                      className="input w-full"
                    />
                  </td>

                  {/* Delete button */}
                  <td className="py-2 text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveItem(index)}
                      className="btn-danger inline-flex items-center justify-center w-7 h-7 rounded"
                      title="삭제"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export type { SelectedItemEntry, SelectedItemsPanelProps };
