import { apiClient } from '../client';
import type { Item, PaginatedResponse } from '../../types';

export const itemsApi = {
  getList: (params?: Record<string, any>) =>
    apiClient.get<PaginatedResponse<Item>>('/api/items', { params }),

  getById: (id: string) =>
    apiClient.get<Item>(`/api/items/${id}`),

  create: (data: Partial<Item>) =>
    apiClient.post<Item>('/api/items', data),

  update: (id: string, data: Partial<Item>) =>
    apiClient.put<Item>(`/api/items/${id}`, data),

  delete: (id: string) =>
    apiClient.delete(`/api/items/${id}`),

  uploadImage: (id: string, file: File) => {
    const form = new FormData();
    form.append('image', file);
    return apiClient.post(`/api/items/${id}/image`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  importExcel: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post('/api/items/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  exportExcel: () =>
    apiClient.get('/api/items/export', { responseType: 'blob' }),
};
