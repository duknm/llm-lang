// LỊCH SỬ THAY ĐỔI
// 2026-12-30: gõ mật khẩu khác thì xóa lỗi của lần gửi trước
// 2026-12-29: tạo file, Admin đặt lại mật khẩu cho một người

import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { ApiError, ConnectionError, apiClient, getUserErrorMessage } from '@/api/client';
import { StatusText } from '@/components/StatusText';
import { Button, ClipboardButton, Input, Modal } from '@/components/ui/primitives';
import { ADMIN_USERS_KEY, userMutationKey } from '@/lib/adminUsers';
import { generatePassword, passwordProblem } from '@/lib/password';
import type { AdminUser } from '@/types/api';

const UNSURE =
  'Không nhận được phản hồi từ máy chủ nên chưa chắc mật khẩu đã được đổi. Hãy bấm "Đặt lại mật khẩu" lần nữa, gửi lại ' +
  'cùng mật khẩu này không sao cả.';

/** Mount it to open it. The password lives only here: once this is closed, nobody can see it again. */
export function ResetPasswordDialog({
  user,
  onClose,
  getReturnFocus,
}: {
  user: AdminUser;
  onClose: () => void;
  getReturnFocus: () => HTMLElement | null;
}) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const [password, setPassword] = useState(generatePassword);
  const [problem, setProblem] = useState<string | null>(null);
  const mutationKey = userMutationKey(user.id);

  const save = useMutation({
    mutationKey,
    // Without variables, and forgotten right away: the cache of mutations must not keep a password.
    mutationFn: () => apiClient.resetUserPassword(user.id, password),
    gcTime: 0,
    onError: (error) => {
      // Refused, so the list is probably out of date.
      if (error instanceof ApiError) void queryClient.invalidateQueries({ queryKey: ADMIN_USERS_KEY });
    },
  });
  const change = (next: string) => {
    setPassword(next);
    setProblem(null);
    // What went wrong was about the password before.
    save.reset();
  };
  const error =
    problem ??
    (save.error instanceof ConnectionError
      ? UNSURE
      : save.error &&
        getUserErrorMessage(
          save.error,
          'Không đặt lại được mật khẩu.',
          // Also from an API that does not have this route yet.
          'Tài khoản này không còn, hoặc máy chủ đang cập nhật. Nếu người này vẫn còn trong danh sách thì thử lại sau ít phút.'
        ));

  return (
    <Modal
      open
      onClose={onClose}
      title="Đặt lại mật khẩu"
      maxWidth="max-w-md"
      isBusy={save.isPending}
      getReturnFocus={getReturnFocus}
    >
      <form
        className="space-y-4 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          // `isPending` is only true once the page is drawn again: a second press can come before that.
          if (save.isSuccess || queryClient.isMutating({ mutationKey }) > 0) return;
          const found = passwordProblem(password);
          setProblem(found);
          if (!found) save.mutate();
        }}
      >
        <div>
          <p className="break-words font-semibold text-ink">{user.displayName}</p>
          <p className="break-all text-ink-soft">{user.email}</p>
        </div>
        {!save.isSuccess && (
          <StatusText tone="warning">
            Người này sẽ bị đăng xuất ở mọi thiết bị và phải đăng nhập lại bằng mật khẩu mới.
          </StatusText>
        )}
        <div className="space-y-1.5">
          <label htmlFor={fieldId} className="block font-medium text-ink">
            Mật khẩu mới
          </label>
          {/* Plain text without autofill, so that the browser does not offer to save it for the account of the Admin. */}
          <Input
            id={fieldId}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            readOnly={save.isSuccess}
            className="h-11 font-mono text-base md:h-10"
            value={password}
            onChange={(e) => change(e.target.value)}
          />
          <div className="flex flex-wrap gap-x-4 text-xs">
            {/* The key: "copied" is not true for another password. */}
            <ClipboardButton
              key={password}
              text={password}
              title="Chép mật khẩu"
              label="Chép mật khẩu"
              failedLabel="Không chép được, hãy chép tay từ ô bên trên"
              className="min-h-11 rounded text-left font-semibold text-accent-text hover:underline md:min-h-9"
            />
            {!save.isSuccess && (
              <button
                type="button"
                onClick={() => change(generatePassword())}
                className="inline-flex min-h-11 items-center gap-1 rounded font-semibold text-accent-text hover:underline md:min-h-9"
              >
                <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" /> Tạo mật khẩu khác
              </button>
            )}
          </div>
        </div>
        {error && (
          <StatusText tone="danger" role="alert">
            {error}
          </StatusText>
        )}
        <div role="status">
          {save.isSuccess && (
            <StatusText tone="success">
              <p>Đã đổi mật khẩu. Hãy chép mật khẩu trên gửi cho người này, và dặn họ tự đổi lại ở trang Hồ sơ.</p>
              <p className="font-semibold">Đóng hộp này rồi thì không xem lại mật khẩu được nữa.</p>
            </StatusText>
          )}
        </div>
        <div className="flex justify-end">
          {save.isSuccess ? (
            <Button key="close" type="button" variant="outline" className="h-11 md:h-9" onClick={onClose}>
              Đóng
            </Button>
          ) : (
            <Button key="save" type="submit" className="h-11 md:h-9">
              {save.isPending ? 'Đang đổi...' : 'Đặt lại mật khẩu'}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
