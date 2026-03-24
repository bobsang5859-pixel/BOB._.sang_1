import React, { useState } from 'react';
import SettingsTab from './SettingsTab';
import OrgManagementTab from './OrgManagementTab';
import UserManagementTab from './UserManagementTab';
import AuditLogTab from './AuditLogTab';
import BackupTab from './BackupTab';
import CalendarTab from './CalendarTab';

const tabs = [
  { key: 'settings', label: '기본설정' },
  { key: 'org', label: '조직관리' },
  { key: 'users', label: '사용자' },
  { key: 'audit', label: '감사로그' },
  { key: 'backup', label: '백업/복원' },
  { key: 'calendar', label: '부서달력' },
] as const;

type TabKey = (typeof tabs)[number]['key'];

export default function SystemPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('settings');

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">시스템 관리</h1>
        <p className="page-subtitle">시스템 설정 및 관리 도구</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.key
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'settings' && <SettingsTab />}
      {activeTab === 'org' && <OrgManagementTab />}
      {activeTab === 'users' && <UserManagementTab />}
      {activeTab === 'audit' && <AuditLogTab />}
      {activeTab === 'backup' && <BackupTab />}
      {activeTab === 'calendar' && <CalendarTab />}
    </div>
  );
}
