import React from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import CostPage from './CostPage';
import SupplyAnalyticsPage from './SupplyAnalyticsPage';
import DemandForecastPage from './DemandForecastPage';
import POStatsPage from './POStatsPage';
import RequestStatsPage from './RequestStatsPage';
import InventoryStatsPage from './InventoryStatsPage';
import StockoutStatsPage from './StockoutStatsPage';
import IncinerationPage from './IncinerationPage';

const navItems = [
  { to: 'cost', label: '비용통계' },
  { to: 'supply', label: '공급분석' },
  { to: 'demand', label: '수요예측' },
  { to: 'po', label: '발주통계' },
  { to: 'requests', label: '신청통계' },
  { to: 'inventory', label: '재고통계' },
  { to: 'stockout', label: '불출통계' },
  { to: 'incineration', label: '소각기록' },
];

export default function StatsPage() {
  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">통계</h1>
        <p className="page-subtitle">병원 물자 통계 및 분석</p>
      </div>

      <div className="flex gap-6">
        {/* Sidebar Navigation */}
        <nav className="w-48 shrink-0">
          <ul className="flex flex-col gap-1">
            {navItems.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `block px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-50 text-blue-700 border-l-4 border-blue-600'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Content Area */}
        <div className="flex-1 min-w-0">
          <Routes>
            <Route index element={<Navigate to="cost" replace />} />
            <Route path="cost" element={<CostPage />} />
            <Route path="supply" element={<SupplyAnalyticsPage />} />
            <Route path="demand" element={<DemandForecastPage />} />
            <Route path="po" element={<POStatsPage />} />
            <Route path="requests" element={<RequestStatsPage />} />
            <Route path="inventory" element={<InventoryStatsPage />} />
            <Route path="stockout" element={<StockoutStatsPage />} />
            <Route path="incineration" element={<IncinerationPage />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
