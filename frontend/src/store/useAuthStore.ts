'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AuthUserPayload } from '@municipal/shared';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUserPayload | null;
  demoMode: boolean;
  toasts: ToastMessage[];
  setAuth: (data: {
    accessToken: string;
    refreshToken: string;
    user: AuthUserPayload;
  }) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  logout: () => void;
  setDemoMode: (enabled: boolean) => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      demoMode: true,
      toasts: [],
      setAuth: ({ accessToken, refreshToken, user }) =>
        set({ accessToken, refreshToken, user }),
      setTokens: (accessToken, refreshToken) =>
        set({ accessToken, refreshToken }),
      logout: () => set({ accessToken: null, refreshToken: null, user: null }),
      setDemoMode: (demoMode) => set({ demoMode }),
      addToast: (toast) =>
        set((state) => ({
          toasts: [...state.toasts, { ...toast, id: `${Date.now()}-${Math.random()}` }],
        })),
      removeToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),
    }),
    {
      name: 'nagar-nigam-auth',
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        demoMode: state.demoMode,
      }),
    }
  )
);

