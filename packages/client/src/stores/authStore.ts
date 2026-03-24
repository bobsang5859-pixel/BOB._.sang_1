import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiClient } from '../api/client';
import type { User } from '../types';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: User | null;
  permissions: string[];
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setToken: (token: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      refreshToken: null,
      user: null,
      permissions: [],
      isAuthenticated: false,

      login: async (username: string, password: string) => {
        const res = await apiClient.post('/api/auth/login', { username, password });
        const { accessToken, refreshToken, user } = res.data;
        set({
          token: accessToken,
          refreshToken,
          user,
          permissions: user.permissions || [],
          isAuthenticated: true,
        });
      },

      logout: async () => {
        try {
          await apiClient.post('/api/auth/logout');
        } catch {
          // Ignore logout errors
        }
        set({
          token: null,
          refreshToken: null,
          user: null,
          permissions: [],
          isAuthenticated: false,
        });
      },

      refresh: async () => {
        const { refreshToken } = get();
        if (!refreshToken) throw new Error('No refresh token');
        const res = await apiClient.post('/api/auth/refresh', { refreshToken });
        const { accessToken } = res.data;
        set({ token: accessToken });
      },

      setToken: (token: string) => set({ token }),
    }),
    {
      name: 'hospital-auth',
      partialize: (state) => ({
        token: state.token,
        refreshToken: state.refreshToken,
        user: state.user,
        permissions: state.permissions,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);
