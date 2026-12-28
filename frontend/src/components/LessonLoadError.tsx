// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, tách từ LessonPage để trang làm quiz dùng chung

import { Link } from 'react-router-dom';
import { getUserErrorMessage, isAccessLost } from '@/api/client';
import { Button, buttonClass } from '@/components/ui/primitives';

export function LessonLoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="max-w-xl mx-auto my-16 px-4 text-center space-y-4">
      <h2 className="text-xl font-bold text-ink">Không thể mở bài học</h2>
      <p role="alert" className="text-sm text-ink-muted">
        {getUserErrorMessage(error, 'Không tải được bài học.')}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {!isAccessLost(error) && (
          <Button size="lg" onClick={onRetry}>
            Tải lại
          </Button>
        )}
        <Link to="/courses" className={buttonClass('outline', 'lg')}>
          Quay lại khóa học
        </Link>
      </div>
    </div>
  );
}
