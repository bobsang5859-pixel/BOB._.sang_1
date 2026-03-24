import { apiClient } from '../client';
import type { Inventory, InventoryLocation, StockOut, PaginatedResponse } from '../../types';

export const inventoryApi = {
  getList: (params?: Record<string, any>) =>
    apiClient.get<PaginatedResponse<Inventory>>('/api/inventory', { params }),

  getLocations: () =>
    apiClient.get<InventoryLocation[]>('/api/inventory/locations'),

  getLowStock: () =>
    apiClient.get<Inventory[]>('/api/inventory/low-stock'),

  // Stock Out
  getWorkboard: () =>
    apiClient.get('/api/stock-out/workboard'),

  getQueue: (params?: Record<string, any>) =>
    apiClient.get('/api/stock-out/queue', { params }),

  createStockOut: (data: any) =>
    apiClient.post<StockOut>('/api/stock-out', data),

  confirmReceipt: (id: string, data: { items: any[] }) =>
    apiClient.post(`/api/stock-out/${id}/confirm-receipt-batch`, data),
};
