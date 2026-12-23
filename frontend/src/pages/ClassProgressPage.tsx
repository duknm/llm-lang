// LỊCH SỬ THAY ĐỔI
// 2026-12-24: 403 và 404 thì không giữ dữ liệu cũ
// 2026-12-23: tên người học dài không tràn ngang
// 2026-12-23: tạo file

import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Users } from 'lucide-react';
import { apiClient } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { WeakItemText } from '@/components/WeakItemText';
import { Card, ProgressBar, Select } from '@/components/ui/primitives';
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

function LearnerRow({ courseId, learner }: { courseId: string; learner: CourseLearnerProgress }) {
  return (
    <li className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
      <div className="min-w-0 space-y-0.5">
        <Link
          to={`/manage/courses/${courseId}/learners/${learner.userId}`}
          className="inline-block max-w-full py-1 font-semibold text-indigo-700 dark:text-indigo-300 underline-offset-2 hover:underline break-words rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
        >
          {learner.displayName}
        </Link>
        <p className="text-xs text-slate-500 dark:text-slate-400 break-all">{learner.email}</p>
        <p className="text-slate-600 dark:text-slate-300">
          {learner.lastActivityAt ? `Học gần nhất: ${formatDateTime(learner.lastActivityAt)}` : 'Chưa học'}
        </p>
        <p className="text-slate-600 dark:text-slate-300">{weakLabel(learner)}</p>
      </div>
      <div className="w-full sm:w-44 shrink-0 space-y-1 text-xs">
        <div className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">
            {learner.completedLessons}/{learner.totalLessons} bài
          </span>
          <span className="font-bold text-indigo-600 dark:text-indigo-400">{learner.progressPercent}%</span>
        </div>
        <ProgressBar value={learner.progressPercent} />
      </div>
    </li>
  );
}

function LearnerList({ courseId }: { courseId: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('sort') ?? DEFAULT_SORT;
  const sort = Object.keys(SORTS).includes(requested) ? requested : DEFAULT_SORT;
  const query = useQuery({
    queryKey: ['manage-course-learners', courseId],
    queryFn: () => apiClient.getCourseLearners(courseId),
  });
  const data = shownData(query);

  return (
    <section aria-labelledby="learners-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="learners-heading" className="text-lg font-bold text-slate-900 dark:text-white">
          Người học{data && ` (${data.total})`}
        </h2>
        {data && data.learners.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="shrink-0">Sắp xếp</span>
            <Select value={sort} onChange={(e) => setSearchParams({ sort: e.target.value }, { replace: true })}>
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
      {data && data.total > data.learners.length && (
        <p className="text-sm text-amber-800 dark:text-amber-200">
          Đang hiện {data.learners.length}/{data.total} người, theo thứ tự ghi danh. Vì danh sách bị cắt, mọi cách sắp xếp,
          kể cả "Lâu không học nhất", chỉ đúng trong phần đang hiện.
        </p>
      )}
      {data &&
        (data.learners.length === 0 ? (
          <Card className="p-6 text-center text-sm text-slate-500">Chưa có người học nào đăng ký khóa học này.</Card>
        ) : (
          <Card>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {[...data.learners].sort(SORTS[sort].compare).map((learner) => (
                <LearnerRow key={learner.userId} courseId={courseId} learner={learner} />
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
        <h2 id="weak-heading" className="text-lg font-bold text-slate-900 dark:text-white">
          Từ lớp hay sai
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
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
          <Card className="p-6 text-center text-sm text-slate-500">
            {data.attemptedLearners === 0 ? 'Chưa ai làm quiz trong khóa này.' : 'Không ai còn yếu từ nào.'}
          </Card>
        ) : (
          <Card>
            <ol className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((item) => (
                <li
                  key={`${item.isQuestion}:${item.text}`}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <WeakItemText item={item} language={data.language} />
                  <div className="shrink-0 sm:text-right">
                    <p className="font-semibold text-rose-700 dark:text-rose-300">
                      {item.weakLearners}/{item.attemptedLearners} người còn yếu
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Tổng {item.wrongCount} lượt sai</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        ))}
      {data && data.total > data.items.length && (
        <p className="text-sm text-slate-500 dark:text-slate-400">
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
          className="inline-flex items-center gap-1.5 py-1 text-sm text-slate-600 dark:text-slate-300 hover:underline rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
        >
          <ArrowLeft className="w-4 h-4" /> Quản lý khóa học
        </Link>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
          <Users className="w-6 h-6 shrink-0 text-indigo-600 dark:text-indigo-400" /> Tiến độ lớp
        </h1>
        {course.data && <p className="text-slate-600 dark:text-slate-300 break-words">{course.data.title}</p>}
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
          <LearnerList courseId={courseId} />
          <WeakWords courseId={courseId} />
        </>
      )}
    </div>
  );
}
