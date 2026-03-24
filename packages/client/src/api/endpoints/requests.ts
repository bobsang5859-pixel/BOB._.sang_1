import { apiClient } from '../client';
import type { WardRequest, PaginatedResponse } from '../../types';

export const requestsApi = {
  getList: (params?: Record<string, any>) =>
    apiClient.get<PaginatedResponse<WardRequest>>('/api/ward-requests', { params }),

  getById: (id: string) =>
    apiClient.get<WardRequest>(`/api/ward-requests/${id}`),

  create: (data: any) =>
    apiClient.post<WardRequest>('/api/ward-requests', data),

  update: (id: string, data: any) =>
    apiClient.put<WardRequest>(`/api/ward-requests/${id}`, data),

  delete: (id: string) =>
    apiClient.delete(`/api/ward-requests/${id}`),

  submit: (id: string) =>
    apiClient.post(`/api/ward-requests/${id}/submit`),

  // Approvals
  getPendingApprovals: (params?: Record<string, any>) =>
    apiClient.get('/api/approvals', { params }),

  decide: (requestId: string, data: { action: string; reason?: string; items?: any[] }) =>
    apiClient.post(`/api/approvals/${requestId}/decide`, data),
};
