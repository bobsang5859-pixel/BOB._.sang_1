import React, { useState } from 'react';
import WardBoardTab from './WardBoardTab';
import PatientListTab from './PatientListTab';
import DiseaseCodeTab from './DiseaseCodeTab';
import PatientStatsTab from './PatientStatsTab';

const tabs = [
  { key: 'ward', label: '병실현황판' },
  { key: 'list', label: '환자리스트' },
  { key: 'vcode', label: 'V코드관리' },
  { key: 'stats', label: '환자통계' },
] as const;

type TabKey = (typeof tabs)[number]['key'];

export default function PatientListPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('list');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  const handlePatientClick = (patientId: string) => {
    setSelectedPatientId(patientId);
    // Future: open patient detail modal / navigate
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">환자 관리</h1>
        <p className="page-subtitle">입원 환자 목록 및 관리</p>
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
      {activeTab === 'ward' && <WardBoardTab onPatientClick={handlePatientClick} />}
      {activeTab === 'list' && <PatientListTab onPatientClick={handlePatientClick} />}
      {activeTab === 'vcode' && <DiseaseCodeTab />}
      {activeTab === 'stats' && <PatientStatsTab />}
    </div>
  );
}
