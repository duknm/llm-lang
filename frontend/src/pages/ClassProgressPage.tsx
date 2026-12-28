// LỊCH SỬ THAY ĐỔI
// 2026-12-28: đổi cách sắp xếp không làm trang nhảy lên đầu
// 2026-12-25: xóa người học gặp lỗi mà dòng đó đã biến mất thì đưa focus về tiêu đề danh sách
// 2026-12-25: thêm nút Xóa khỏi lớp ở khóa Riêng tư
// 2026-12-24: màu theo vai trò, cảnh báo có icon, mèo ở danh sách trống
// 2026-12-24: 403 và 404 thì không giữ dữ liệu cũ
// 2026-12-23: tên người học dài không tràn ngang
// 2026-12-23: tạo file

import { useEffect, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, UserMinus, Users } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { WeakItemText } from '@/components/WeakItemText';
import { Button, Card, ProgressBar, Select } from '@/components/ui/primitives';
import { refreshCourseData } from '@/lib/courseCache';
import { formatDateTime } from '@/lib/utils';
import type { CourseLearnerProgress } from '@/types/api';

const weakCount = (learner: CourseLearnerProgress) => learner.weakWordCount + learner.weakQuestionCount;
/** Someone who never started counts as away the longest. */
const lastActive = (learner: CourseLearnerProgress) => (learner.lastActivityAt ? Date.parse(learner.lastActivityAt) : 0);

const SORTS: Record<string, { label: string; compare: (a: CourseLearnerProgress, b: CourseLearnerProgress) => number }> = {
  idle: { label: 'Lâu không học nhất', compare: (a, b) => lastActive(a) - lastActive(b) },
  weak: { label: 'Còn yếu nhiều nhất', compare: (a, b) => weakCount(b) - weakCount(a) },
  progress: { label: 'Tiến độ thấp nhất', compare: (a, b) => a.progressPercent - b.progressPercent },
  name: { label: 'Tên', compare: (a, b) => a.displayName.localeCompare(b.displayName, 'vi') },
};
const DEFAULT_SORT = 'idle';

function weakLabel(learner: CourseLearnerProgress): string {
  const parts = [
    learner.weakWordCount > 0 && `${learner.weakWordCount} từ`,
    learner.weakQuestionCount > 0 && `${learner.weakQuestionCount} câu hỏi`,
  ].filter(Boolean);
  return parts.length > 0 ? `Còn yếu: ${parts.join(', ')}` : 'Không có mục còn yếu';
}

function LearnerRow({
  courseId,
  learner,
  onRemove,
  isRemoveDisabled,
}: {
  courseId: string;
  learner: CourseLearnerProgress;
  /** Missing for a public course: there anyone can enroll again. */
  onRemove?: (button: HTMLButtonElement) => void;
  isRemoveDisabled: boolean;
}) {
  return (
    <li className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
      <div className="min-w-0 space-y-0.5">
        <Link
          to={`/manage/courses/${courseId}/learners/${learner.userId}`}
          className="inline-block max-w-full py-1 font-semibold text-accent-text underline-offset-2 hover:underline break-words rounded"
        >
          {learner.displayName}
        </Link>
        <p className="text-xs text-ink-muted break-all">{learner.email}</p>
        <p className="text-ink-soft">
          {learner.lastActivityAt ? `Học gần nhất: ${formatDateTime(learner.lastActivityAt)}` : 'Chưa học'}
        </p>
        <p className="text-ink-soft">{weakLabel(learner)}</p>
      </div>
      <div className="w-full sm:w-44 shrink-0 space-y-1 text-xs">
        <div className="flex justify-between">
          <span className="text-ink-muted">
            {learner.completedLessons}/{learner.totalLessons} bài
          </span>
          <span className="font-bold text-accent-text">{learner.progressPercent}%</span>
        </div>
        <ProgressBar value={learner.progressPercent} />
        {onRemove && (
          <div className="-ml-3 sm:-mr-3 sm:ml-0 sm:text-right">
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Xóa ${learner.displayName} khỏi lớp`}
              className="text-danger hover:text-danger"
              disabled={isRemoveDisabled}
              onClick={(e) => onRemove(e.currentTarget)}
            >
              <UserMinus className="h-3.5 w-3.5" aria-hidden="true" /> Xóa khỏi lớp
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

function LearnerList({ courseId, isPrivate }: { courseId: string; isPrivate: boolean }) {
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pressedRef = useRef<HTMLButtonElement | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('sort') ?? DEFAULT_SORT;
  const sort = Object.keys(SORTS).includes(requested) ? requested : DEFAULT_SORT;
  const query = useQuery({
    queryKey: ['manage-course-learners', courseId],
    queryFn: () => apiClient.getCourseLearners(courseId),
  });
  const data = shownData(query);

  const removal = useMutation({
    mutationFn: (learner: CourseLearnerProgress) => apiClient.removeLearner(courseId, learner.userId),
    // The button that had the focus goes away with its row.
    onSuccess: () => headingRef.current?.focus(),
    // Also after an error: they may be gone already, or the answer got lost. Until then nothing else can be pressed.
    onSettled: () => refreshCourseData(queryClient),
  });
  // The error shows after the class was loaded again. Their row may be gone all the same, and the focus with it.
  useEffect(() => {
    if (removal.isError && !pressedRef.current?.isConnected) headingRef.current?.focus();
  }, [removal.isError]);
  const confirmRemoval = (learner: CourseLearnerProgress, button: HTMLButtonElement) => {
    const question =
      `Xóa ${learner.displayName} khỏi lớp? Tiến độ, kết quả quiz và thẻ ôn của người này vẫn được giữ.\n\n` +
      'Nếu còn mã mời thì người đó vào lại được. Muốn chặn, hãy đổi mã mời ở trang Quản lý.';
    if (!window.confirm(question)) return;
    pressedRef.current = button;
    removal.mutate(learner);
  };

  return (
    <section aria-labelledby="learners-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 ref={headingRef} tabIndex={-1} id="learners-heading" className="text-lg font-bold text-ink">
          Người học{data && ` (${data.total})`}
        </h2>
        {data && data.learners.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <span className="shrink-0">Sắp xếp</span>
            <Select
              value={sort}
              onChange={(e) => setSearchParams({ sort: e.target.value }, { replace: true, preventScrollReset: true })}
            >
              {Object.entries(SORTS).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>
      <QueryStatus
        query={query}
        loading="Đang tải danh sách người học..."
        fallback="Không tải được danh sách người học."
        notFound="Không tìm thấy khóa học."
      />
      {removal.isSuccess && (
        <StatusText tone="success" role="status">
          Đã xóa {removal.variables.displayName} khỏi lớp. Tiến độ vẫn được giữ.
        </StatusText>
      )}
      {removal.error && (
        <StatusText tone="danger" role="alert">
          {getUserErrorMessage(removal.error, 'Không thể xóa người học khỏi lớp.')}
        </StatusText>
      )}
      {data && data.total > data.learners.length && (
        <StatusText tone="warning">
          Đang hiện {data.learners.length}/{data.total} người, theo thứ tự ghi danh. Vì danh sách bị cắt, mọi cách sắp xếp,
          kể cả "Lâu không học nhất", chỉ đúng trong phần đang hiện.
        </StatusText>
      )}
      {data &&
        (data.learners.length === 0 ? (
          <EmptyCard pose="sleepy">Chưa có người học nào đăng ký khóa học này.</EmptyCard>
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {[...data.learners].sort(SORTS[sort].compare).map((learner) => (
                <LearnerRow
                  key={learner.userId}
                  courseId={courseId}
                  learner={learner}
                  onRemove={isPrivate ? (button) => confirmRemoval(learner, button) : undefined}
                  isRemoveDisabled={removal.isPending}
                />
              ))}
            </ul>
          </Card>
        ))}
    </section>
  );
}

function WeakWords({ courseId }: { courseId: string }) {
  const query = useQuery({
    queryKey: ['manage-course-weak-words', courseId],
    queryFn: () => apiClient.getCourseWeakWords(courseId),
  });
  const data = shownData(query);

  return (
    <section aria-labelledby="weak-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="weak-heading" className="text-lg font-bold text-ink">
          Từ lớp hay sai
        </h2>
        <p className="text-sm text-ink-muted">
          Còn yếu là còn sai ở lần làm quiz gần nhất. Tổng lượt sai tính cả các lần làm trước.
        </p>
      </div>
      <QueryStatus
        query={query}
        loading="Đang tải từ lớp hay sai..."
        fallback="Không tải được từ lớp hay sai."
        notFound="Không tìm thấy khóa học."
      />
      {data &&
        (data.items.length === 0 ? (
          <EmptyCard pose={data.attemptedLearners === 0 ? undefined : 'happy'}>
            {data.attemptedLearners === 0 ? 'Chưa ai làm quiz trong khóa này.' : 'Không ai còn yếu từ nào.'}
          </EmptyCard>
        ) : (
          <Card>
            <ol className="divide-y divide-line">
              {data.items.map((item) => (
                <li
                  key={`${item.isQuestion}:${item.text}`}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <WeakItemText item={item} language={data.language} />
                  <div className="shrink-0 sm:text-right">
                    <p className="font-semibold text-danger">
                      {item.weakLearners}/{item.attemptedLearners} người còn yếu
                    </p>
                    <p className="text-xs text-ink-muted">Tổng {item.wrongCount} lượt sai</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        ))}
      {data && data.total > data.items.length && (
        <p className="text-sm text-ink-muted">
          Đang hiện {data.items.length}/{data.total} mục.
        </p>
      )}
    </section>
  );
}

/** How a class is doing, for the course owner and Admin. */
export function ClassProgressPage() {
  const courseId = useParams().courseId!;
  // Same key as the manage page, so the title is usually there already.
  const course = useQuery({
    queryKey: ['manage-course-detail', courseId],
    queryFn: () => apiClient.getManageCourseDetail(courseId),
  });

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="space-y-2">
        <Link
          to="/manage"
          className="inline-flex items-center gap-1.5 py-1 text-sm text-ink-soft hover:underline rounded"
        >
          <ArrowLeft className="w-4 h-4" /> Quản lý khóa học
        </Link>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
          <Users className="w-6 h-6 shrink-0 text-accent-text" /> Tiến độ lớp
        </h1>
        {course.data && <p className="text-ink-soft break-words">{course.data.title}</p>}
      </div>

      {course.error && !course.data ? (
        <QueryStatus
          query={course}
          loading=""
          fallback="Không tải được khóa học."
          notFound="Không tìm thấy khóa học."
        />
      ) : (
        <>
          <LearnerList courseId={courseId} isPrivate={course.data?.visibility === 'Private'} />
          <WeakWords courseId={courseId} />
        </>
      )}
    </div>
  );
}
