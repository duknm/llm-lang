// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm tỉ lệ đúng theo chương
// 2026-12-29: danh sách người học thành bảng (điện thoại: mỗi người một khối), thêm dòng tóm tắt; cách sắp xếp chuyển sang lib/learners
// 2026-12-29: thành tab Học viên của khóa: tên khóa và lối về nằm ở đầu trang chung
// 2026-12-28: đổi cách sắp xếp không làm trang nhảy lên đầu
// 2026-12-25: xóa người học gặp lỗi mà dòng đó đã biến mất thì đưa focus về tiêu đề danh sách
// 2026-12-25: thêm nút Xóa khỏi lớp ở khóa Riêng tư
// 2026-12-24: màu theo vai trò, cảnh báo có icon, mèo ở danh sách trống
// 2026-12-24: 403 và 404 thì không giữ dữ liệu cũ
// 2026-12-23: tên người học dài không tràn ngang
// 2026-12-23: tạo file

import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserMinus } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { ChapterScores } from '@/components/manage/ChapterScores';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { WeakItemText } from '@/components/WeakItemText';
import { Button, Card, ProgressBar, Select } from '@/components/ui/primitives';
import { refreshCourseData } from '@/lib/courseCache';
import { LEARNER_SORTS, countActivity, learnerSearch, sortLearners, toLearnerSort, weakLabel } from '@/lib/learners';
import { formatDateTime } from '@/lib/utils';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';
import type { CourseLearnerProgress } from '@/types/api';

// Below `md` every row is a block of its own. Changing `display` takes the meaning of a table away, so the roles say it.
const cellClass = 'block py-0.5 md:table-cell md:px-3 md:py-2.5 md:align-middle';
/** Stands for the column heading, which a phone does not show. */
const cellLabel = 'text-ink-muted md:hidden';

function LearnerRow({
  courseId,
  learner,
  sort,
  onRemove,
  isRemoveDisabled,
}: {
  courseId: string;
  learner: CourseLearnerProgress;
  sort: string;
  /** Missing for a public course: there anyone can enroll again. */
  onRemove?: (button: HTMLButtonElement) => void;
  isRemoveDisabled: boolean;
}) {
  const weak = weakLabel(learner);
  return (
    <tr role="row" className="block border-b border-line py-3 text-ink-soft md:table-row md:py-0 md:hover:bg-raised">
      <th role="rowheader" scope="row" className={`${cellClass} text-left font-normal`}>
        <Link
          to={`/manage/courses/${courseId}/learners/${learner.userId}${learnerSearch(sort)}`}
          className="inline-flex min-h-11 max-w-full items-center rounded font-semibold text-accent-text underline-offset-2 hover:underline md:min-h-0"
        >
          <span className="min-w-0 break-words">{learner.displayName}</span>
        </Link>
        <span className="block break-all text-xs text-ink-muted">{learner.email}</span>
      </th>
      <td role="cell" className={cellClass}>
        <div className="flex max-w-sm items-center gap-3 tabular-nums">
          <ProgressBar value={learner.progressPercent} className="flex-1" />
          <span className="w-10 shrink-0 text-right font-semibold text-ink">{learner.progressPercent}%</span>{' '}
          <span className="shrink-0 text-xs text-ink-muted">
            {learner.completedLessons}/{learner.totalLessons} bài
          </span>
        </div>
      </td>
      <td role="cell" className={cellClass}>
        {learner.lastActivityAt ? (
          <>
            <span className={cellLabel}>Học gần nhất: </span>
            {formatDateTime(learner.lastActivityAt)}
          </>
        ) : (
          'Chưa học'
        )}
      </td>
      <td role="cell" className={cellClass}>
        {weak ? (
          <>
            <span className={cellLabel}>Còn yếu: </span>
            {weak}
          </>
        ) : (
          <span className="text-ink-muted">Không có mục còn yếu</span>
        )}
      </td>
      {onRemove && (
        <td role="cell" className={`${cellClass} md:text-right`}>
          <Button
            variant="ghost"
            aria-label={`Xóa ${learner.displayName} khỏi lớp`}
            className="-ml-3 h-11 px-3 text-danger hover:text-danger md:ml-0 md:h-9"
            disabled={isRemoveDisabled}
            onClick={(e) => onRemove(e.currentTarget)}
          >
            <UserMinus className="h-4 w-4" aria-hidden="true" /> Xóa khỏi lớp
          </Button>
        </td>
      )}
    </tr>
  );
}

function LearnerList({ courseId, isPrivate }: { courseId: string; isPrivate: boolean }) {
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pressedRef = useRef<HTMLButtonElement | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const sort = toLearnerSort(searchParams.get('sort'));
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
      'Nếu còn mã mời thì người đó vào lại được. Muốn chặn, hãy đổi mã mời ở tab Cài đặt.';
    if (!window.confirm(question)) return;
    pressedRef.current = button;
    removal.mutate(learner);
  };

  const isCut = Boolean(data && data.total > data.learners.length);
  const activity = countActivity(data?.learners ?? [], Date.now());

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
              className="h-11 md:h-9"
              value={sort}
              onChange={(e) => setSearchParams({ sort: e.target.value }, { replace: true, preventScrollReset: true })}
            >
              {Object.entries(LEARNER_SORTS).map(([key, { label }]) => (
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
      {data && isCut && (
        <StatusText tone="warning">
          Đang hiện {data.learners.length}/{data.total} người, theo thứ tự ghi danh. Vì danh sách bị cắt, mọi cách sắp xếp,
          kể cả "Lâu không học nhất", chỉ đúng trong phần đang hiện.
        </StatusText>
      )}
      {data &&
        (data.learners.length === 0 ? (
          <EmptyCard pose="sleepy">Chưa có người học nào đăng ký khóa học này.</EmptyCard>
        ) : (
          <>
            <p className="text-sm text-ink-soft">
              Học trong 7 ngày qua: <strong className="text-ink">{activity.active}</strong> · Nghỉ hơn 7 ngày:{' '}
              <strong className="text-ink">{activity.away}</strong> · Chưa học:{' '}
              <strong className="text-ink">{activity.notStarted}</strong>
              {isCut && ' (trong phần đang hiện)'}
            </p>
            <table role="table" aria-labelledby="learners-heading" className="block w-full border-t border-line text-sm md:table">
              <thead role="rowgroup" className="hidden text-left text-xs text-ink-muted md:table-header-group">
                <tr role="row" className="border-b border-line">
                  {['Người học', 'Tiến độ', 'Học gần nhất', 'Còn yếu'].map((label) => (
                    <th key={label} role="columnheader" scope="col" className="px-3 py-2 font-semibold">
                      {label}
                    </th>
                  ))}
                  {isPrivate && (
                    <th role="columnheader" scope="col" className="px-3 py-2">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody role="rowgroup" className="block md:table-row-group">
                {sortLearners(data.learners, sort).map((learner) => (
                  <LearnerRow
                    key={learner.userId}
                    courseId={courseId}
                    learner={learner}
                    sort={sort}
                    onRemove={isPrivate ? (button) => confirmRemoval(learner, button) : undefined}
                    isRemoveDisabled={removal.isPending}
                  />
                ))}
              </tbody>
            </table>
          </>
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
  const { course } = useManagedCourse();
  return (
    <div className="w-full max-w-6xl px-4 sm:px-6 py-6 space-y-8">
      <LearnerList courseId={course.id} isPrivate={course.visibility === 'Private'} />
      <ChapterScores courseId={course.id} />
      <WeakWords courseId={course.id} />
    </div>
  );
}
