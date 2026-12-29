// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, khóa cache và khóa thao tác của trang Tài khoản

import type { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { AdminUser } from '@/types/api';

export const ADMIN_USERS_KEY = ['admin-users'];

/** Shared by everything that changes one account: only one of them at a time. */
export const userMutationKey = (userId: string) => ['change-user', userId];

/** Loads the list right now. Not with a refetch, which would wait for the network to come back. */
export async function loadUsers(queryClient: QueryClient): Promise<AdminUser[]> {
  const users = await apiClient.getAdminUsers();
  queryClient.setQueryData(ADMIN_USERS_KEY, users);
  return users;
}
