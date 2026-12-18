/**
 * Trang quản trị phân quyền người dùng dành riêng cho Admin (F17):
 * - Nâng quyền từ `Learner` lên `Author` hoặc thu hồi quyền `Author` về `Learner`.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownCircle, ArrowUpCircle, Search, ShieldCheck } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Input, RoleBadge } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import type { UserRole } from '@/types/api';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const { data: users = [], isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiClient.getAdminUsers(),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      apiClient.updateUserRole(userId, role),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setMessage(`Đã cập nhật vai trò của "${updated.displayName}" thành ${updated.role}.`);
    },
    onError: (err) => {
      setMessage(err instanceof Error ? err.message : 'Không thể đổi vai trò.');
    },
  });

  const filtered = users.filter((u) => {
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
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
          <span>{message}</span>
          <button onClick={() => setMessage(null)} className="text-xs font-bold underline">
            Đóng
          </button>
        </div>
      )}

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
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center space-y-2">
                    <p role="alert" className="text-sm text-slate-700 dark:text-slate-300">
                      {getUserErrorMessage(
                        error,
                        'Không tải được danh sách tài khoản.',
                        'Không tìm thấy trang quản lý người dùng.'
                      )}
                    </p>
                    <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
                      Tải lại
                    </Button>
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
