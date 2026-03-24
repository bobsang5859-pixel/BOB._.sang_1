import { apiClient } from '../client';
import type { User } from '../../types';

export const authApi = {
  login: (username: string, password: string) =>
    apiClient.post<{ accessToken: string; refreshToken: string; user: User }>(
      '/api/auth/login',
      { username, password },
    ),

  logout: () => apiClient.post('/api/auth/logout'),

  refresh: (refreshToken: string) =>
    apiClient.post<{ accessToken: string }>('/api/auth/refresh', { refreshToken }),

  me: () => apiClient.get<User>('/api/auth/me'),
};
