/**
 * Route Guard bảo vệ các trang yêu cầu đăng nhập hoặc phân quyền vai trò (Learner / Author / Admin):
 * - Chưa đăng nhập: chuyển hướng về `/login` kèm đường dẫn gốc trong `location.state.from`.
 * - Không đủ quyền (ví dụ Learner truy cập `/manage`): hiển thị thông báo lỗi 403 rõ ràng.
 */
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import type { UserRole } from '@/types/api';

export function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: UserRole[];
}) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-sm text-slate-500">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    const from = location.pathname + location.search + location.hash;
    return <Navigate to="/login" state={{ from }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="max-w-lg mx-auto my-16 p-6 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 text-center">
        <h2 className="text-lg font-bold text-rose-700 dark:text-rose-300">Không có quyền truy cập (403)</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Tài khoản hiện tại của bạn có vai trò <b>{user.role}</b>, không được phép truy cập khu vực dành cho{' '}
          <b>{roles.join(' / ')}</b>.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
