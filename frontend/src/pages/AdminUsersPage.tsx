// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem; lỗi đổi vai trò hiện trong khung đỏ

/**
 * Trang quản trị phân quyền người dùng dành riêng cho Admin (F17):
 * - Nâng quyền từ `Learner` lên `Author` hoặc thu hồi quyền `Author` về `Learner`.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownCircle, ArrowUpCircle, Search, ShieldCheck } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Input, RoleBadge } from '@/components/ui/primitives';
import { cn, formatDateTime } from '@/lib/utils';
import type { UserRole } from '@/types/api';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const query = useQuery({ queryKey: ['admin-users'], queryFn: () => apiClient.getAdminUsers() });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      apiClient.updateUserRole(userId, role),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setMessage({
        text: `Đã cập nhật vai trò của "${updated.displayName}" thành ${updated.role}.`,
        isError: false,
      });
    },
    onError: (error) => setMessage({ text: getUserErrorMessage(error, 'Không thể đổi vai trò.'), isError: true }),
  });

  const filtered = shownData(query)?.filter((u) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            Quản lý tài khoản &amp; Cấp quyền Author
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Theo thiết kế phân quyền (F17): Người dùng không thể tự đăng ký làm Author mà do Admin xét duyệt cấp quyền.
          </p>
        </div>

        <div className="relative w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <Input
            className="pl-9"
            placeholder="Tìm theo tên hoặc email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {message && (
        <div
          className={cn(
            'px-4 py-3 rounded-xl border text-sm flex items-center justify-between',
            message.isError
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          )}
        >
          <span role={message.isError ? 'alert' : 'status'}>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-xs font-bold underline">
            Đóng
          </button>
        </div>
      )}

      <QueryStatus
        query={query}
        loading="Đang tải danh sách tài khoản..."
        fallback="Không tải được danh sách tài khoản."
        notFound="Không tìm thấy trang quản lý người dùng."
      />
      {filtered && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3.5">Tên hiển thị</th>
                  <th className="px-4 py-3.5">Email</th>
                  <th className="px-4 py-3.5">Vai trò hiện tại</th>
                  <th className="px-4 py-3.5">Ngày tham gia</th>
                  <th className="px-4 py-3.5 text-right">Cấp / Thu quyền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                      {u.displayName}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {u.email}
                    </td>
                    <td className="px-4 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {u.id === currentUser?.id ? (
                        <span className="text-xs text-slate-400">Tài khoản của bạn</span>
                      ) : u.role === 'Learner' ? (
                        <Button
                          size="sm"
                          disabled={roleMutation.isPending}
                          onClick={() => roleMutation.mutate({ userId: u.id, role: 'Author' })}
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          Nâng lên Author
                        </Button>
                      ) : u.role === 'Author' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={roleMutation.isPending}
                          onClick={() => roleMutation.mutate({ userId: u.id, role: 'Learner' })}
                        >
                          <ArrowDownCircle className="w-3.5 h-3.5 text-rose-500" />
                          Thu quyền về Learner
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">Quản trị viên</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
