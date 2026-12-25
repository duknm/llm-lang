// LỊCH SỬ THAY ĐỔI
// 2026-12-25: tạo file, trang nhập mã mời

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient, getUserErrorMessage } from '@/api/client';
import { Cat } from '@/components/Cat';
import { StatusText } from '@/components/StatusText';
import { Button, Card, Input, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { refreshCourseData } from '@/lib/courseCache';
import { joinPath, readInviteHash } from '@/lib/inviteCode';

/** An API from before invite codes knows this address only as a course to read. */
const isOldApi = (error: unknown) => error instanceof ApiError && error.status === 405;

function JoinForm({ linkCode }: { linkCode: string }) {
  const { user, isLoading, sessionError } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [code, setCode] = useState(linkCode);
  const isGuest = !user && !isLoading && !sessionError;
  // Logging in or registering leads back here with the code.
  const backHere = { from: joinPath(code.trim()) };

  const join = useMutation({
    mutationFn: () => apiClient.joinCourse(code),
    onSuccess: ({ slug }) => {
      void refreshCourseData(queryClient);
      navigate(`/courses/${encodeURIComponent(slug)}`, { replace: true });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isGuest) navigate('/login', { state: backHere });
    else if (user && !join.isPending) join.mutate();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="invite-code" className="mb-1.5 block text-sm font-semibold text-ink">
          Mã mời
        </label>
        <Input
          id="invite-code"
          required
          maxLength={100}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="VD: ABCDE-23456"
          className="font-mono"
          value={code}
          readOnly={join.isPending}
          onChange={(e) => {
            setCode(e.target.value);
            if (join.error) join.reset();
          }}
        />
        <p className="mt-1.5 text-xs text-ink-muted">Viết hoa hay thường, có gạch ngang hay không đều được.</p>
      </div>

      {join.error && (
        <StatusText tone="danger" role="alert">
          {isOldApi(join.error)
            ? 'Máy chủ đang cập nhật, vui lòng thử lại sau vài phút.'
            : getUserErrorMessage(join.error, 'Không vào được khóa học.')}
        </StatusText>
      )}

      {isGuest ? (
        <div className="space-y-3">
          <p className="text-sm text-ink-soft">Bạn cần có tài khoản để vào khóa học. Mã mời vẫn được giữ nguyên.</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/login" state={backHere} className={buttonClass('primary', 'lg', 'flex-1 whitespace-nowrap')}>
              Đăng nhập
            </Link>
            <Link to="/register" state={backHere} className={buttonClass('outline', 'lg', 'flex-1 whitespace-nowrap')}>
              Đăng ký
            </Link>
          </div>
        </div>
      ) : (
        <Button type="submit" size="lg" className="w-full" disabled={!user || join.isPending}>
          {join.isPending ? 'Đang vào khóa học...' : 'Vào khóa học'}
        </Button>
      )}
    </form>
  );
}

/** Open to guests too: an invite link is often the first page someone sees. */
export function JoinPage() {
  const { hash } = useLocation();
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="mb-6 text-center">
        <Cat className="mx-auto mb-3" />
        <h1 className="text-2xl font-bold text-ink">Vào khóa học bằng mã mời</h1>
        <p className="mt-1 text-sm text-ink-muted">Khóa học riêng tư chỉ mở cho người có mã.</p>
      </div>
      <Card className="p-6">
        {/* Another invite link opened in the same tab changes only the hash, without loading the page again. */}
        <JoinForm key={hash} linkCode={readInviteHash(hash)} />
      </Card>
    </div>
  );
}
