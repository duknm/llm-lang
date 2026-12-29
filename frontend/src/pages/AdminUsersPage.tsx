// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thành trang Tài khoản: đặt lại mật khẩu, xóa tài khoản; điện thoại mỗi người một khối; khóa nút theo từng người
// 2026-12-24: vai trò và nút không ngắt dòng, ô tìm kiếm vừa màn hình hẹp, bảng chừa chỗ cho viền focus
// 2026-12-24: màu theo vai trò, câu báo có icon; viết lại mô tả trang
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem; lỗi đổi vai trò hiện trong khung đỏ

/**
 * Trang Tài khoản, chỉ dành cho Admin:
 * - Cấp hoặc thu quyền Tác giả.
 * - Đặt lại mật khẩu, xóa tài khoản. Tài khoản Admin không có các thao tác này.
 */
import { useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownCircle, ArrowUpCircle, KeyRound, MoreHorizontal, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { DeleteUserDialog } from '@/components/admin/DeleteUserDialog';
import { ResetPasswordDialog } from '@/components/admin/ResetPasswordDialog';
import { MORE_BUTTON } from '@/components/manage/ChapterPanel';
import { PopupMenu, popupItemClass } from '@/components/PopupMenu';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Input, RoleBadge } from '@/components/ui/primitives';
import { ADMIN_USERS_KEY, userMutationKey } from '@/lib/adminUsers';
import { refreshCourseData } from '@/lib/courseCache';
import { cn, formatDateTime } from '@/lib/utils';
import type { AdminUser, UserRole } from '@/types/api';

interface Message {
  text: string;
  isError: boolean;
}

// Below `md` every row is a block of its own. Changing `display` takes the meaning of a table away, so the roles say it.
// Nothing here may cut off what sticks out: the menu of the last row does.
const cellClass = 'block py-0.5 md:table-cell md:px-4 md:py-3 md:align-middle';

function UserRow({
  user,
  isSelf,
  onMessage,
  onResetPassword,
  onDelete,
}: {
  user: AdminUser;
  isSelf: boolean;
  onMessage: (message: Message) => void;
  onResetPassword: () => void;
  onDelete: () => void;
}) {
  const queryClient = useQueryClient();
  // By key and not by `isPending`: the row may be filtered away and come back while its change is still under way.
  const mutationKey = userMutationKey(user.id);
  const isChanging = useIsMutating({ mutationKey }) > 0;
  const setRole = useMutation({
    mutationKey,
    mutationFn: (role: UserRole) => apiClient.updateUserRole(user.id, role),
    onSuccess: (updated) =>
      onMessage({ text: `Đã cập nhật vai trò của "${updated.displayName}" thành ${updated.role}.`, isError: false }),
    onError: (error) => onMessage({ text: getUserErrorMessage(error, 'Không thể đổi vai trò.'), isError: true }),
    // Also after an error: the list may be out of date, or the answer got lost. Until then nothing else can be pressed.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ADMIN_USERS_KEY }),
  });
  const press = (role: UserRole) => {
    // `isChanging` is only true once the page is drawn again: a second press can come before that.
    if (queryClient.isMutating({ mutationKey }) === 0) setRole.mutate(role);
  };
  const itemIcon = 'h-4 w-4 shrink-0';

  return (
    <tr role="row" className="block px-4 py-3 text-ink-soft md:table-row md:p-0 md:hover:bg-raised">
      <th role="rowheader" scope="row" className={cn(cellClass, 'text-left font-normal')}>
        <span className="block font-semibold text-ink [overflow-wrap:anywhere]">{user.displayName}</span>
        <span className="block break-all text-xs">{user.email}</span>
      </th>
      <td role="cell" className={cn(cellClass, 'md:whitespace-nowrap')}>
        <RoleBadge role={user.role} />
      </td>
      <td role="cell" className={cn(cellClass, 'text-xs text-ink-muted')}>
        <span className="md:hidden">Tham gia: </span>
        {formatDateTime(user.createdAt)}
      </td>
      <td role="cell" className={cellClass}>
        {user.role === 'Admin' ? (
          <span className="block text-xs text-ink-muted md:text-right">{isSelf ? 'Tài khoản của bạn' : 'Quản trị viên'}</span>
        ) : (
          // On a phone the menu opens to the left, so its button has to be on the right.
          <div className="flex items-center justify-between gap-1 pt-1 md:justify-end md:pt-0">
            <Button
              variant={user.role === 'Learner' ? 'primary' : 'outline'}
              size="sm"
              className="h-11 whitespace-nowrap md:h-8"
              disabled={isChanging}
              onClick={() => press(user.role === 'Learner' ? 'Author' : 'Learner')}
            >
              {user.role === 'Learner' ? (
                <>
                  <ArrowUpCircle aria-hidden="true" className="h-3.5 w-3.5" /> Nâng lên Author
                </>
              ) : (
                <>
                  <ArrowDownCircle aria-hidden="true" className="h-3.5 w-3.5 text-danger" /> Thu quyền về Learner
                </>
              )}
              <span className="sr-only">: {user.displayName}</span>
            </Button>
            <PopupMenu
              label={`Thao tác khác với ${user.displayName}`}
              trigger={<MoreHorizontal aria-hidden="true" className="h-5 w-5" />}
              triggerClassName={MORE_BUTTON}
            >
              <button type="button" disabled={isChanging} onClick={onResetPassword} className={popupItemClass()}>
                <KeyRound aria-hidden="true" className={itemIcon} /> Đặt lại mật khẩu
              </button>
              <button
                type="button"
                disabled={isChanging}
                onClick={onDelete}
                className={popupItemClass('text-danger hover:text-danger')}
              >
                <Trash2 aria-hidden="true" className={itemIcon} /> Xóa tài khoản
              </button>
            </PopupMenu>
          </div>
        )}
      </td>
    </tr>
  );
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** The person was just deleted, but the list on screen still has them. */
  const isRowGone = useRef(false);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  /** With the person as they were then, in case they disappear from the list. */
  const [dialog, setDialog] = useState<{ kind: 'reset' | 'delete'; user: AdminUser } | null>(null);

  const query = useQuery({ queryKey: ADMIN_USERS_KEY, queryFn: () => apiClient.getAdminUsers() });
  const users = shownData(query);
  const filtered = users?.filter((u) => {
    const q = search.trim().toLowerCase();
    return u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  const chosen = dialog && (users?.find(({ id }) => id === dialog.user.id) ?? dialog.user);
  // Back to the row by default. Nobody is there when that person is gone from the list.
  const getReturnFocus = () =>
    isRowGone.current || !users?.some(({ id }) => id === dialog?.user.id) ? headingRef.current : null;

  const open = (kind: 'reset' | 'delete', user: AdminUser) => {
    isRowGone.current = false;
    setMessage(null);
    setDialog({ kind, user });
  };
  const handleDeleted = (user: AdminUser, isByOther: boolean) => {
    // Right away, also when the list cannot be loaded again.
    queryClient.setQueryData<AdminUser[]>(ADMIN_USERS_KEY, (old) => old?.filter(({ id }) => id !== user.id));
    void queryClient.invalidateQueries({ queryKey: ADMIN_USERS_KEY });
    // Their courses have a new owner, and their classes one learner less.
    void refreshCourseData(queryClient);
    const moved = user.courseCount ? ` ${user.courseCount} khóa học đã chuyển sang tài khoản của bạn.` : '';
    setMessage({
      text: isByOther
        ? `Tài khoản của "${user.displayName}" đã được xóa ở nơi khác.`
        : `Đã xóa tài khoản của "${user.displayName}".${moved}`,
      isError: false,
    });
    isRowGone.current = true;
    setDialog(null);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-ink flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="w-6 h-6 text-accent-text" />
            Tài khoản
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Cấp quyền Tác giả, đặt lại mật khẩu cho người quên, xóa tài khoản.
          </p>
        </div>

        <div className="relative w-full shrink-0 sm:w-64">
          <Search aria-hidden="true" className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="h-11 pl-9 md:h-9"
            aria-label="Tìm theo tên hoặc email"
            placeholder="Tìm theo tên hoặc email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {message && (
        <div
          className={cn(
            'px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3',
            message.isError
              ? 'bg-danger-soft border-danger-line text-danger'
              : 'bg-success-soft border-success-line text-success'
          )}
        >
          <StatusText
            tone={message.isError ? 'danger' : 'success'}
            role={message.isError ? 'alert' : 'status'}
            className="min-w-0 [overflow-wrap:anywhere]"
          >
            {message.text}
          </StatusText>
          <button onClick={() => setMessage(null)} className="min-h-11 shrink-0 px-2 text-xs font-bold underline md:min-h-8">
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
      {filtered?.length === 0 && (
        <p role="status" className="py-6 text-center text-sm text-ink-muted">
          Không có tài khoản nào khớp với từ đang tìm.
        </p>
      )}
      {filtered && filtered.length > 0 && (
        <Card>
          <table role="table" aria-label="Danh sách tài khoản" className="block w-full text-left text-sm md:table">
            <thead role="rowgroup" className="hidden border-b border-line text-xs text-ink-muted md:table-header-group">
              <tr role="row">
                {['Tài khoản', 'Vai trò', 'Ngày tham gia'].map((label) => (
                  <th key={label} role="columnheader" scope="col" className="px-4 py-3 font-semibold">
                    {label}
                  </th>
                ))}
                <th role="columnheader" scope="col" className="px-4 py-3">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="block divide-y divide-line md:table-row-group">
              {filtered.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  isSelf={u.id === currentUser?.id}
                  onMessage={setMessage}
                  onResetPassword={() => open('reset', u)}
                  onDelete={() => open('delete', u)}
                />
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {chosen && dialog.kind === 'reset' && (
        <ResetPasswordDialog user={chosen} onClose={() => setDialog(null)} getReturnFocus={getReturnFocus} />
      )}
      {chosen && dialog.kind === 'delete' && (
        <DeleteUserDialog
          user={chosen}
          onClose={() => setDialog(null)}
          onDeleted={(isByOther) => handleDeleted(chosen, isByOther)}
          getReturnFocus={getReturnFocus}
        />
      )}
    </div>
  );
}
