/**
 * Context quản lý phiên đăng nhập JWT & thông tin người dùng hiện tại (F1):
 * - Khởi tạo phiên bằng cách đọc `accessToken` từ `localStorage` và gọi `GET /api/auth/me`.
 * - Xóa toàn bộ cache TanStack Query khi đăng nhập hoặc đăng xuất để tránh rò rỉ dữ liệu giữa các vai trò.
 */
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AUTH_UNAUTHORIZED_EVENT,
  apiClient,
  getStoredToken,
  setStoredToken,
} from '@/api/client';
import type { User } from '@/types/api';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, password: string, displayName: string) => Promise<User>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const queryClient = useQueryClient();

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const me = await apiClient.me();
      setUser(me);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [queryClient]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await apiClient.login(email, password);
    setStoredToken(res.accessToken);
    setUser(res.user);
    queryClient.clear();
    return res.user;
  };

  const register = async (email: string, password: string, displayName: string): Promise<User> => {
    const res = await apiClient.register(email, password, displayName);
    setStoredToken(res.accessToken);
    setUser(res.user);
    queryClient.clear();
    return res.user;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    queryClient.clear();
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
