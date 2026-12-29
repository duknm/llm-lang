// LỊCH SỬ THAY ĐỔI
// 2026-12-29: luật mật khẩu chuyển sang lib/password
// 2026-12-28: mật khẩu có nút hiện chữ; nối nhãn với ô, trình duyệt điền được email và mật khẩu
// 2026-12-25: đăng ký xong thì quay lại trang đang cần (vd trang mã mời)
// 2026-12-24: câu báo lỗi có icon và được trình đọc màn hình đọc
// 2026-12-24: mèo mun, màu theo vai trò; viết lại câu giới thiệu
// 2026-12-23: placeholder email sang example.com

import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Cat } from '@/components/Cat';
import { PasswordInput } from '@/components/PasswordInput';
import { StatusText } from '@/components/StatusText';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Input } from '@/components/ui/primitives';
import { MIN_PASSWORD_LENGTH, passwordProblem } from '@/lib/password';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string })?.from || '/courses';

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      await register(email, password, displayName);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="text-center mb-6">
        <Cat className="mx-auto mb-3" />
        <h1 className="text-2xl font-bold text-ink">Tạo tài khoản Người học</h1>
        <p className="text-sm text-ink-muted mt-1">
          Học miễn phí và lưu tiến độ của bạn
        </p>
      </div>

      <Card className="p-6">
        {error && (
          <StatusText
            tone="danger"
            role="alert"
            className="mb-4 rounded-lg border border-danger-line bg-danger-soft px-3.5 py-2.5"
          >
            {error}
          </StatusText>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="register-name" className="block text-xs font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
              Tên hiển thị
            </label>
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              required
              placeholder="Nguyễn Văn A"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="register-email" className="block text-xs font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
              Email
            </label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              required
              placeholder="ban@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="register-password" className="block text-xs font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
              Mật khẩu
            </label>
            <PasswordInput
              id="register-password"
              autoComplete="new-password"
              required
              placeholder={`Ít nhất ${MIN_PASSWORD_LENGTH} ký tự`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="register-confirm" className="block text-xs font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
              Nhập lại mật khẩu
            </label>
            <PasswordInput
              id="register-confirm"
              autoComplete="new-password"
              required
              placeholder="Nhập lại mật khẩu"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={submitting}>
            {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký ngay'}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-soft">
          Đã có tài khoản?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-accent-text hover:underline">
            Đăng nhập
          </Link>
        </p>
      </Card>
    </div>
  );
}
