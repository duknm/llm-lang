// LỊCH SỬ THAY ĐỔI
// 2026-12-24: vai trò và nút không ngắt dòng, ô tìm kiếm vừa màn hình hẹp, bảng chừa chỗ cho viền focus
// 2026-12-24: màu theo vai trò, câu báo có icon; viết lại mô tả trang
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
import { StatusText } from '@/components/StatusText';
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
          <h1 className="text-2xl font-bold text-ink flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-accent-text" />
            Quản lý tài khoản &amp; Cấp quyền Author
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Người dùng không tự đăng ký làm Tác giả được. Quản trị cấp quyền ở đây.
          </p>
        </div>

        <div className="relative w-64 max-w-full">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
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
              ? 'bg-danger-soft border-danger-line text-danger'
              : 'bg-success-soft border-success-line text-success'
          )}
        >
          <StatusText tone={message.isError ? 'danger' : 'success'} role={message.isError ? 'alert' : 'status'}>
            {message.text}
          </StatusText>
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
          <div className="scroll-p-2 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-raised text-xs uppercase tracking-wider text-ink-muted border-b border-line">
                <tr>
                  <th className="px-4 py-3.5">Tên hiển thị</th>
                  <th className="px-4 py-3.5">Email</th>
                  <th className="px-4 py-3.5">Vai trò hiện tại</th>
                  <th className="px-4 py-3.5">Ngày tham gia</th>
                  <th className="px-4 py-3.5 text-right">Cấp / Thu quyền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-raised">
                    <td className="px-4 py-3.5 font-semibold text-ink">
                      {u.displayName}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-ink-soft">
                      {u.email}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink-muted">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      {u.id === currentUser?.id ? (
                        <span className="text-xs text-ink-muted">Tài khoản của bạn</span>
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
                          <ArrowDownCircle className="w-3.5 h-3.5 text-danger" />
                          Thu quyền về Learner
                        </Button>
                      ) : (
                        <span className="text-xs text-ink-muted">Quản trị viên</span>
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
