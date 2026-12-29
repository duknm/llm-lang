// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, Admin xóa tài khoản của một người

import { useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, ConnectionError, apiClient, getUserErrorMessage, isEndpointUnavailableError } from '@/api/client';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Modal } from '@/components/ui/primitives';
import { ADMIN_USERS_KEY, loadUsers, userMutationKey } from '@/lib/adminUsers';
import type { AdminUser } from '@/types/api';

/** Mount it to open it. */
export function DeleteUserDialog({
  user,
  onClose,
  onDeleted,
  getReturnFocus,
}: {
  user: AdminUser;
  onClose: () => void;
  /** Also called when this was closed by leaving the page meanwhile. `isByOther`: the account was gone already. */
  onDeleted: (isByOther: boolean) => void;
  getReturnFocus: () => HTMLElement | null;
}) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const [typedEmail, setTypedEmail] = useState('');
  /** A request got no answer, and the list could not be loaded since. */
  const isUnsure = useRef(false);
  const isConfirmed = typedEmail.trim().toLowerCase() === user.email.toLowerCase();
  const mutationKey = userMutationKey(user.id);

  const isGone = async () => {
    const users = await loadUsers(queryClient);
    isUnsure.current = false;
    return !users.some(({ id }) => id === user.id);
  };
  const remove = useMutation({
    mutationKey,
    /** Whether someone else had deleted it. */
    mutationFn: async () => {
      if (isUnsure.current && (await isGone())) return false;
      try {
        await apiClient.deleteUser(user.id);
        return false;
      } catch (error) {
        const isNotFound = isEndpointUnavailableError(error);
        if (!isNotFound && !(error instanceof ConnectionError)) throw error;
        // Only the list can tell. A 404 also comes from an API that does not have this route yet.
        isUnsure.current = !isNotFound;
        if (await isGone().catch(() => false)) return isNotFound;
        throw error;
      }
    },
    onSuccess: (isByOther) => onDeleted(isByOther),
    onError: (error) => {
      if (error instanceof ApiError) void queryClient.invalidateQueries({ queryKey: ADMIN_USERS_KEY });
    },
  });

  const errorText = () => {
    if (isEndpointUnavailableError(remove.error)) return 'Chưa xóa được. Máy chủ có thể đang cập nhật, vui lòng thử lại sau ít phút.';
    if (!(remove.error instanceof ConnectionError)) return getUserErrorMessage(remove.error, 'Không xóa được tài khoản.');
    return isUnsure.current
      ? 'Mất kết nối nên chưa biết tài khoản đã được xóa chưa. Bấm "Xóa tài khoản" để kiểm tra lại, nếu còn thì sẽ xóa.'
      : 'Mất kết nối khi đang xóa. Đã kiểm tra lại: tài khoản này vẫn còn, bạn có thể xóa lại.';
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Xóa tài khoản"
      maxWidth="max-w-md"
      isBusy={remove.isPending}
      getReturnFocus={getReturnFocus}
    >
      <form
        className="space-y-4 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          // `isPending` is only true once the page is drawn again: a second press can come before that.
          if (isConfirmed && queryClient.isMutating({ mutationKey }) === 0) remove.mutate();
        }}
      >
        <div>
          <p className="break-words font-semibold text-ink">{user.displayName}</p>
          <p className="break-all text-ink-soft">{user.email}</p>
        </div>
        <StatusText tone="warning">
          <p>Xóa luôn tiến độ học, bài làm và thẻ ôn của người này. Không lấy lại được.</p>
        </StatusText>
        {/* Missing from an API older than this field. */}
        {user.courseCount !== 0 && (
          <p className="text-ink">
            {user.courseCount === undefined
              ? 'Nếu người này có khóa học thì các khóa đó sẽ chuyển sang tài khoản của bạn.'
              : `${user.courseCount} khóa học của người này sẽ chuyển sang tài khoản của bạn.`}
          </p>
        )}
        <div className="space-y-1.5">
          <label htmlFor={fieldId} className="block font-medium text-ink">
            Gõ lại email của người này để xác nhận
          </label>
          <Input
            id={fieldId}
            type="text"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="h-11 md:h-10"
            value={typedEmail}
            onChange={(e) => setTypedEmail(e.target.value)}
          />
        </div>
        {remove.error && (
          <StatusText tone="danger" role="alert">
            {errorText()}
          </StatusText>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-11 md:h-9" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" variant="danger" className="h-11 md:h-9" disabled={!isConfirmed}>
            {remove.isPending ? 'Đang xóa...' : 'Xóa tài khoản'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
