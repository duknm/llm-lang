// LỊCH SỬ THAY ĐỔI
// 2026-12-28: mật khẩu có nút hiện chữ; nối nhãn với ô, trình duyệt điền được email và mật khẩu
// 2026-12-25: link sang trang đăng ký giữ trang cần quay lại
// 2026-12-24: câu báo lỗi có icon và được trình đọc màn hình đọc
// 2026-12-24: tên LLMoon, mèo mun, màu theo vai trò
// 2026-12-23: placeholder email sang example.com
// 2026-12-18: đổi tên thành LLM, email mẫu sang @example.com, bỏ câu chữ chấm code
// 2026-12-18: gỡ isMockMode; đăng nhập nhanh chỉ hiện khi chạy dev

import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Cat } from '@/components/Cat';
import { PasswordInput } from '@/components/PasswordInput';
import { StatusText } from '@/components/StatusText';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Input, RoleBadge } from '@/components/ui/primitives';

const DEMO_ACCOUNTS = [
  {
    label: 'Moi (Người học)',
    email: 'learner@example.com',
    password: 'Learner@123',
    role: 'Learner' as const,
    desc: 'Học khóa học & theo dõi tiến độ',
  },
  {
    label: 'Miz (Tác giả)',
    email: 'author@example.com',
    password: 'Author@123',
    role: 'Author' as const,
    desc: 'Tạo/sửa khóa học, chương & bài học',
  },
  {
    label: 'Đức (Quản trị)',
    email: 'admin@example.com',
    password: 'Admin@123',
    role: 'Admin' as const,
    desc: 'Toàn quyền nội dung & cấp/thu quyền Author',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string })?.from || '/courses';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = async (accEmail: string, accPass: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(accEmail, accPass);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="text-center mb-6">
        <Cat className="mx-auto mb-3" />
        <h1 className="text-2xl font-bold text-ink">Đăng nhập vào LLMoon</h1>
        <p className="text-sm text-ink-muted mt-1">
          Học ngoại ngữ theo lộ trình, từng bài một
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
            <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
              Email
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              placeholder="ban@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
              Mật khẩu
            </label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={submitting}>
            {submitting ? 'Đang xử lý...' : 'Đăng nhập'}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-soft">
          Chưa có tài khoản?{' '}
          <Link to="/register" state={location.state} className="font-semibold text-accent-text hover:underline">
            Đăng ký miễn phí
          </Link>
        </p>
      </Card>

      {import.meta.env.DEV && (
        <Card className="mt-5 p-4 bg-accent-soft border-accent">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-text mb-2.5">
            <Sparkles className="w-3.5 h-3.5" />
            Đăng nhập nhanh tài khoản Seed (Backend Development DB)
          </div>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={submitting}
                onClick={() => handleQuickLogin(acc.email, acc.password)}
                className="w-full text-left p-2.5 rounded-xl border border-line bg-surface hover:border-accent-text transition-colors flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-semibold text-ink">{acc.label}</div>
                  <div className="text-xs text-ink-muted">{acc.desc}</div>
                </div>
                <RoleBadge role={acc.role} />
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
