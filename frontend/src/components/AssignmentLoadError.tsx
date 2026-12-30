// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, báo không mở được bài về nhà và câu trả lời còn trên máy

import { Link } from 'react-router-dom';
import { getUserErrorMessage, isAccessLost } from '@/api/client';
import { Button, buttonClass } from '@/components/ui/primitives';
import { readQuizDraft } from '@/lib/quizDraft';

/** Also when it was taken back, or given to others, while the learner was at it. */
export function AssignmentLoadError({ error, onRetry, draftKey }: { error: unknown; onRetry: () => void; draftKey: string }) {
  const isGone = isAccessLost(error);
  return (
    <main className="mx-auto my-16 max-w-xl space-y-4 px-4 text-center">
      <h1 className="text-xl font-bold text-ink">Không mở được bài tập</h1>
      <p role="alert" className="text-sm text-ink-soft">
        {getUserErrorMessage(error, 'Không tải được bài tập.')}
      </p>
      {isGone && readQuizDraft(draftKey) && (
        <p className="text-sm text-ink-soft">
          Câu trả lời của bạn vẫn được giữ trên máy này. Nếu đúng bài này mở lại cho bạn thì bạn làm tiếp được.
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {!isGone && (
          <Button size="lg" onClick={onRetry}>
            Tải lại
          </Button>
        )}
        <Link to="/" className={buttonClass('outline', 'lg')}>
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
