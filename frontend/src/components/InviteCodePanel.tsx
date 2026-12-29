// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nằm ở tab Cài đặt của khóa; nút và ô đủ cao để bấm trên điện thoại
// 2026-12-25: tạo file, khung mã mời của khóa Riêng tư ở trang Quản lý

import { useId } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, RefreshCw } from 'lucide-react';
import { ConnectionError, apiClient, getUserErrorMessage } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, ClipboardButton, Input } from '@/components/ui/primitives';
import { formatInviteCode, joinPath } from '@/lib/inviteCode';
import type { CourseSummary } from '@/types/api';

function CopyField({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label htmlFor={id} className="text-xs font-semibold text-ink-soft">
          {label}
        </label>
        {/* The key: what it says about copying the old code is not true for a new one. */}
        <ClipboardButton
          key={value}
          text={value}
          title={copyLabel}
          label={copyLabel}
          failedLabel="Không chép được, hãy chép tay từ ô bên dưới"
          className="min-h-11 rounded py-1 text-left md:min-h-0 text-xs font-semibold text-accent-text hover:underline"
        />
      </div>
      {/* A field, so that it can be selected by hand when the browser blocks copying. */}
      <Input id={id} readOnly value={value} className="h-11 font-mono md:h-9" onFocus={(e) => e.target.select()} />
    </div>
  );
}

/** For the owner of a private course and Admin. Give it the course id as key, so that nothing stays from another course. */
export function InviteCodePanel({ course }: { course: CourseSummary }) {
  const queryClient = useQueryClient();
  const queryKey = ['manage-invite-code', course.id];
  const query = useQuery({ queryKey, queryFn: () => apiClient.getInviteCode(course.id) });
  const code = shownData(query)?.code;

  const change = useMutation({
    mutationFn: () => apiClient.changeInviteCode(course.id),
    onSuccess: (changed) => {
      queryClient.setQueryData(queryKey, changed);
      // Someone else may have changed it at the same time, and only the last code works.
      return queryClient.invalidateQueries({ queryKey });
    },
    // Without an answer, the code on screen may not work any more.
    onError: (error) =>
      error instanceof ConnectionError ? queryClient.invalidateQueries({ queryKey }) : undefined,
  });

  return (
    <section aria-labelledby="invite-heading" className="space-y-3 rounded-xl border border-line bg-page p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="invite-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
          <KeyRound className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" /> Mã mời
        </h2>
        <Button
          variant="outline"
          size="sm"
          className="h-11 md:h-8"
          disabled={!code || change.isPending}
          onClick={() => {
            if (window.confirm('Đổi mã mời? Mã và link cũ hết dùng được ngay. Người đã vào khóa không bị ảnh hưởng.')) {
              change.mutate();
            }
          }}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {change.isPending ? 'Đang đổi...' : 'Đổi mã'}
        </Button>
      </div>
      <p className="text-sm text-ink-soft">Ai có mã hoặc link này cũng vào được khóa học.</p>
      {course.status === 'Draft' && (
        <StatusText tone="warning">Khóa đang ở Nháp nên mã chưa dùng được. Xuất bản rồi mới gửi cho người học.</StatusText>
      )}
      <QueryStatus query={query} loading="Đang tải mã mời..." fallback="Không tải được mã mời." />
      {code && (
        <>
          <CopyField label="Mã" value={formatInviteCode(code)} copyLabel="Chép mã" />
          <CopyField
            label="Link mời"
            value={window.location.origin + joinPath(formatInviteCode(code))}
            copyLabel="Chép link"
          />
        </>
      )}
      {change.isSuccess && (
        <StatusText tone="success" role="status">
          Đã đổi mã. Mã cũ không còn dùng được.
        </StatusText>
      )}
      {change.error && (
        <StatusText tone="danger" role="alert">
          {getUserErrorMessage(change.error, 'Không thể đổi mã mời.')}
        </StatusText>
      )}
    </section>
  );
}
