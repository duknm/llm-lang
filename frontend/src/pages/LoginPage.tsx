// LỊCH SỬ THAY ĐỔI
// 2026-12-23: placeholder email sang example.com
// 2026-12-18: đổi tên thành LLM, email mẫu sang @example.com, bỏ câu chữ chấm code
// 2026-12-18: gỡ isMockMode; đăng nhập nhanh chỉ hiện khi chạy dev

import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Code2, Sparkles } from 'lucide-react';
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
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-white flex items-center justify-center mx-auto mb-3 shadow-md">
          <Code2 className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Đăng nhập vào LLM</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Học ngoại ngữ theo lộ trình, từng bài một
        </p>
      </div>

      <Card className="p-6">
        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Email
            </label>
            <Input
              type="email"
              required
              placeholder="ban@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Mật khẩu
            </label>
            <Input
              type="password"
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

        <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            Đăng ký miễn phí
          </Link>
        </p>
      </Card>

      {import.meta.env.DEV && (
        <Card className="mt-5 p-4 bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200/80 dark:border-indigo-900/60">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-2.5">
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
                className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{acc.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{acc.desc}</div>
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
