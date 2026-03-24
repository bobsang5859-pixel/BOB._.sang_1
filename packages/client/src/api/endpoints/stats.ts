import { apiClient } from '../client';

export const statsApi = {
  getSummary: () =>
    apiClient.get('/api/stats/summary'),

  getCostStatistics: (params?: Record<string, any>) =>
    apiClient.get('/api/stats/cost/statistics', { params }),

  materializeCost: (year_month?: string) =>
    apiClient.post('/api/stats/cost/materialize', { year_month }),
};
