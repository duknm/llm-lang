// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm changePassword: nhận token mới mà giữ nguyên trang và cache
// 2026-12-26: mỗi lần kiểm tra phiên có dấu nhận dạng riêng, chỉ lần mới nhất được dùng
// 2026-12-26: thêm updateUser để nhận lựa chọn vừa lưu mà không xóa cache
// 2026-12-24: theo kịp khi tab khác đăng xuất, đổi tài khoản hoặc đăng nhập lại
// 2026-12-23: chỉ đăng xuất khi API trả 401; lỗi khác giữ phiên và cho thử lại (sessionError)

/**
 * Context quản lý phiên đăng nhập JWT & thông tin người dùng hiện tại (F1):
 * - Khởi tạo phiên bằng cách đọc `accessToken` từ `localStorage` và gọi `GET /api/auth/me`.
 * - Xóa toàn bộ cache TanStack Query khi đăng nhập hoặc đăng xuất để tránh rò rỉ dữ liệu giữa các vai trò.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AUTH_UNAUTHORIZED_EVENT,
  TOKEN_STORAGE_KEY,
  apiClient,
  getStoredToken,
  getUserErrorMessage,
  readUserId,
  setStoredToken,
  withPasswordLock,
} from '@/api/client';
import type { User } from '@/types/api';

interface AuthContextValue {
  user: User | null;
  /** The session is being checked. Also true for a check in the background, while `user` is already known. */
  isLoading: boolean;
  /** Why the stored session could not be checked. It has not ended; `refreshMe` tries again. */
  sessionError: string | null;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, password: string, displayName: string) => Promise<User>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  /** Takes over a newer answer of the API about the user shown. Pages and their data stay as they are. */
  updateUser: (next: User) => void;
  /** Other devices are signed out. This one goes on with a new token: pages and their data stay as they are. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  // Refs, because the answer to a check needs the values of now, not those of when it was sent.
  const shownUser = useRef<User | null>(null);
  /** The token this tab works with. Another tab can replace the stored one at any time. */
  const sessionToken = useRef(getStoredToken());
  /** The newest check, while it runs. Compared as an object: two checks can be of the same token. */
  const runningCheck = useRef<{ token: string } | null>(null);

  /** Starts a session with the stored token, or ends it with null. A check that is still running is dropped. */
  const changeSession = useCallback(
    (next: User | null) => {
      sessionToken.current = getStoredToken();
      runningCheck.current = null;
      shownUser.current = next;
      queryClient.clear();
      setUser(next);
      setSessionError(null);
      setIsLoading(false);
    },
    [queryClient]
  );

  const refreshMe = useCallback(async (): Promise<void> => {
    const token = getStoredToken();
    if (token !== sessionToken.current) {
      const current = shownUser.current;
      const owner = token && readUserId(token);
      // Waiting for the answer would leave one person's page open while its requests already use the other's token.
      if (!token || !current || (owner && owner !== current.id)) changeSession(null);
      sessionToken.current = token;
    }
    if (!token) {
      setIsLoading(false);
      return;
    }
    if (runningCheck.current?.token === token) return;

    const check = { token };
    runningCheck.current = check;
    setIsLoading(true);
    let me: User | null = null;
    let failure: unknown;
    try {
      me = await apiClient.me();
    } catch (error) {
      failure = error;
    }

    // The answer can take minutes. By then a login, a logout, a 401 or a newer check has taken over.
    if (runningCheck.current !== check) return;
    runningCheck.current = null;
    // Replaced by another tab, whose event is still on its way. Only a new token leads here, so this ends.
    if (getStoredToken() !== token) return refreshMe();

    setIsLoading(false);
    if (!me) {
      setSessionError(getUserErrorMessage(failure, 'Vui lòng thử lại.'));
      return;
    }
    if (shownUser.current && shownUser.current.id !== me.id) queryClient.clear();
    shownUser.current = me;
    setUser(me);
    setSessionError(null);
    // What failed together with the session check works again now.
    void queryClient.refetchQueries({ type: 'active', predicate: (query) => query.state.status === 'error' });
  }, [changeSession, queryClient]);

  const updateUser = useCallback(
    (next: User) => {
      // The answer may come after someone else has logged in.
      if (shownUser.current?.id !== next.id) return;
      shownUser.current = next;
      setUser(next);
      if (!runningCheck.current) return;
      // A check sent before this change could still answer with what was there before it: drop it and ask again.
      runningCheck.current = null;
      void refreshMe();
    },
    [refreshMe]
  );

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const handleUnauthorized = () => changeSession(null);
    // Only sent for changes made by other tabs. The key is null after localStorage.clear().
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === TOKEN_STORAGE_KEY) void refreshMe();
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
      window.removeEventListener('storage', handleStorage);
    };
  }, [changeSession, refreshMe]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await apiClient.login(email, password);
    setStoredToken(res.accessToken);
    changeSession(res.user);
    return res.user;
  };

  const register = async (email: string, password: string, displayName: string): Promise<User> => {
    const res = await apiClient.register(email, password, displayName);
    setStoredToken(res.accessToken);
    changeSession(res.user);
    return res.user;
  };

  const changePassword = (currentPassword: string, newPassword: string) =>
    withPasswordLock(async () => {
      const token = getStoredToken();
      const res = await apiClient.changePassword(currentPassword, newPassword);
      // By now they may have logged out, or someone else may have logged in, here or in another tab. Another token of the
      // same person was refused together with the old one.
      const stored = getStoredToken();
      if (stored !== token && (!stored || readUserId(stored) !== res.user.id)) return;
      setStoredToken(res.accessToken);
      sessionToken.current = getStoredToken();
      updateUser(res.user);
    });

  const logout = () => {
    setStoredToken(null);
    changeSession(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, sessionError, login, register, logout, refreshMe, updateUser, changePassword }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
