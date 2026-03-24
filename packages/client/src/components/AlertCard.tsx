import React from 'react';

export interface AlertCardProps {
  title: string;
  count: number;
  urgentCount?: number;
  description?: string;
  icon?: React.ReactNode;
  color: 'red' | 'yellow' | 'blue' | 'green';
  onClick?: () => void;
}

const bgMap: Record<string, string> = {
  red: 'bg-red-50 border-red-200',
  yellow: 'bg-yellow-50 border-yellow-200',
  blue: 'bg-blue-50 border-blue-200',
  green: 'bg-green-50 border-green-200',
};

const iconBgMap: Record<string, string> = {
  red: 'bg-red-100 text-red-600',
  yellow: 'bg-yellow-100 text-yellow-600',
  blue: 'bg-blue-100 text-blue-600',
  green: 'bg-green-100 text-green-600',
};

const countColorMap: Record<string, string> = {
  red: 'text-red-700',
  yellow: 'text-yellow-700',
  blue: 'text-blue-700',
  green: 'text-green-700',
};

export default function AlertCard({
  title,
  count,
  urgentCount,
  icon,
  color,
  onClick,
}: AlertCardProps) {
  return (
    <div
      className={`rounded-lg border-2 p-4 flex items-center gap-4 ${bgMap[color]} ${
        onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''
      }`}
      onClick={onClick}
    >
      {/* Icon */}
      <div className={`flex items-center justify-center w-12 h-12 rounded-full ${iconBgMap[color]}`}>
        {icon}
      </div>

      {/* Counts */}
      <div className="flex-1 text-right">
        <p className="text-sm font-medium text-gray-600">{title}</p>
        <p className={`text-2xl font-bold ${countColorMap[color]}`}>{count}</p>
        {urgentCount != null && urgentCount > 0 && (
          <p className="text-xs font-semibold text-red-600">
            긴급 {urgentCount}건
          </p>
        )}
      </div>
    </div>
  );
}
