// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, tự đổi mật khẩu trong hồ sơ

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { ConnectionError, getUserErrorMessage } from '@/api/client';
import { PasswordInput } from '@/components/PasswordInput';
import { StatusText } from '@/components/StatusText';
import { Button, Card } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { MIN_ADMIN_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordProblem } from '@/lib/password';

const UNSURE =
  'Không nhận được phản hồi từ máy chủ nên chưa chắc mật khẩu đã được đổi. Nếu bạn bị đăng xuất, hãy đăng nhập bằng ' +
  'mật khẩu mới; không được thì dùng mật khẩu cũ.';
const mutationKey = ['change-password'];

export function ChangePasswordForm() {
  const { user, changePassword } = useAuth();
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeated, setRepeated] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const minLength = user?.role === 'Admin' ? MIN_ADMIN_PASSWORD_LENGTH : MIN_PASSWORD_LENGTH;

  const save = useMutation({
    mutationKey,
    // Without variables, and forgotten right away: the cache of mutations must not keep a password.
    mutationFn: () => changePassword(current, next),
    gcTime: 0,
    onSuccess: () => {
      setCurrent('');
      setNext('');
      setRepeated('');
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // `isPending` is only true once the page is drawn again: a second press can come before that.
    if (queryClient.isMutating({ mutationKey }) > 0) return;
    const found =
      passwordProblem(next, minLength) ??
      (next !== repeated ? 'Hai lần nhập mật khẩu mới không giống nhau.' : null) ??
      (next === current ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : null);
    setProblem(found);
    if (found) save.reset();
    else save.mutate();
  };

  const error =
    problem ??
    (save.error instanceof ConnectionError
      ? UNSURE
      : save.error &&
        getUserErrorMessage(
          save.error,
          'Không đổi được mật khẩu. Vui lòng thử lại.',
          'Máy chủ đang cập nhật nên chưa đổi được mật khẩu. Vui lòng thử lại sau ít phút.'
        ));
  const fields = [
    { id: 'current-password', label: 'Mật khẩu hiện tại', autoComplete: 'current-password', value: current, set: setCurrent },
    {
      id: 'new-password', label: 'Mật khẩu mới', autoComplete: 'new-password', value: next, set: setNext,
      placeholder: `Ít nhất ${minLength} ký tự`,
    },
    { id: 'repeat-password', label: 'Nhập lại mật khẩu mới', autoComplete: 'new-password', value: repeated, set: setRepeated },
  ];

  return (
    <section aria-labelledby="change-password-heading">
      <Card className="p-6 space-y-4">
        <div className="space-y-1">
          <h2 id="change-password-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
            <KeyRound className="w-5 h-5 text-accent-text" aria-hidden="true" />
            Đổi mật khẩu
          </h2>
          <p className="text-sm text-ink-soft">
            Đổi xong, các thiết bị khác đang dùng tài khoản này sẽ bị đăng xuất. Thiết bị này vẫn đăng nhập.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="max-w-sm space-y-4">
          {/* Tells a password manager whose password this is. */}
          <input type="text" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
          {fields.map(({ id, label, value, set, ...field }) => (
            <div key={id} className="space-y-1.5">
              <label htmlFor={id} className="block text-sm font-medium text-ink">
                {label}
              </label>
              {/* Not disabled while saving: that would take the focus away from the keyboard. */}
              <PasswordInput
                {...field}
                id={id}
                required
                readOnly={save.isPending}
                value={value}
                onChange={(e) => {
                  set(e.target.value);
                  setProblem(null);
                  if (!save.isIdle) save.reset();
                }}
              />
            </div>
          ))}
          <Button type="submit" className="h-11 md:h-9" aria-disabled={save.isPending}>
            {save.isPending ? 'Đang đổi...' : 'Đổi mật khẩu'}
          </Button>
          <div role="status">
            {save.isSuccess && <StatusText tone="success">Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.</StatusText>}
          </div>
          {error && (
            <StatusText tone="danger" role="alert">
              {error}
            </StatusText>
          )}
        </form>
      </Card>
    </section>
  );
}
