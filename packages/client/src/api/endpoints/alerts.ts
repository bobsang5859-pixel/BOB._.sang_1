import { apiClient } from '../client';
import type { DepletionAlert, ReorderRecommendation, UsageAnomaly, AlertDashboard } from '../../types';

export const alertsApi = {
  getDepletionAlerts: (params?: Record<string, any>) =>
    apiClient.get<DepletionAlert[]>('/api/alerts/depletion', { params }),

  triggerDepletion: () =>
    apiClient.post('/api/alerts/depletion/run'),

  getReorderRecommendations: (params?: Record<string, any>) =>
    apiClient.get<ReorderRecommendation[]>('/api/alerts/reorder', { params }),

  decideReorder: (id: string, data: { status: 'ACCEPTED' | 'REJECTED' }) =>
    apiClient.put(`/api/alerts/reorder/${id}`, data),

  getAnomalies: (params?: Record<string, any>) =>
    apiClient.get<UsageAnomaly[]>('/api/alerts/anomalies', { params }),

  resolveAnomaly: (id: string, data: { resolve_note: string }) =>
    apiClient.put(`/api/alerts/anomalies/${id}/resolve`, data),

  getDashboard: () =>
    apiClient.get<AlertDashboard>('/api/alerts/dashboard'),
};
