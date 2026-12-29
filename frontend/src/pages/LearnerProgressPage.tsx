// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nằm trong khung chung của khóa; link về tab Học viên
// 2026-12-28: mở hay đóng một lần làm thì trang giữ nguyên chỗ đang cuộn
// 2026-12-24: màu theo vai trò, mèo ở danh sách trống
// 2026-12-24: 403 và 404 thì không giữ dữ liệu cũ
// 2026-12-23: đóng lần làm mở từ trong trang thì lùi lại, để Back một lần là về trang lớp; chữ dài không tràn ngang
// 2026-12-23: tạo file

import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Circle } from 'lucide-react';
import { apiClient } from '@/api/client';
import { AttemptDetail } from '@/components/AttemptDetail';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { WeakItemText } from '@/components/WeakItemText';
import { Card, Modal, ProgressBar } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import type { LearnerAttempt, LearnerLesson, LearnerProgress } from '@/types/api';

const linkClass =
  'inline-block max-w-full break-words py-1 font-medium text-accent-text underline-offset-2 hover:underline rounded';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Opens the attempt through the address, so a reload shows it again. */
const attemptLink = (attemptId: string) => ({
  to: { search: `?attempt=${encodeURIComponent(attemptId)}` },
  // Tells that the previous history entry is this page without the attempt.
  state: { openedFromPage: true },
  preventScrollReset: true,
});

function LessonRow({ lesson }: { lesson: LearnerLesson }) {
  const Icon = lesson.isCompleted ? CheckCircle2 : Circle;
  return (
    <li className="p-4 space-y-1 text-sm">
      <p className="text-xs text-ink-muted break-words">{lesson.chapterTitle}</p>
      <div className="flex items-start gap-2">
        <Icon
          aria-hidden="true"
          className={`mt-0.5 w-4 h-4 shrink-0 ${lesson.isCompleted ? 'text-success' : 'text-ink-muted'}`}
        />
        <p className="min-w-0 break-words font-medium text-ink">
          {lesson.title}{' '}
          <span className="font-normal text-ink-muted">
            ({lesson.isCompleted ? 'đã xong' : 'chưa xong'})
          </span>
        </p>
      </div>
      {!lesson.hasQuiz ? (
        <p className="pl-6 text-ink-muted">Bài không có quiz</p>
      ) : !lesson.latestAttemptId ? (
        <p className="pl-6 text-ink-muted">Chưa làm quiz</p>
      ) : (
        <div className="pl-6 text-ink-soft">
          <p>
            {lesson.attemptCount} lần làm · Cao nhất {lesson.bestScorePercent}% · Gần nhất {lesson.latestScorePercent}%
          </p>
          <Link
            {...attemptLink(lesson.latestAttemptId)}
            aria-label={`Xem lần gần nhất của bài ${lesson.title}`}
            className={linkClass}
          >
            Xem lần gần nhất{lesson.latestAttemptAt && ` (${formatDateTime(lesson.latestAttemptAt)})`}
          </Link>
        </div>
      )}
    </li>
  );
}

function AttemptRow({ attempt }: { attempt: LearnerAttempt }) {
  return (
    <li className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
      <div className="min-w-0">
        <Link {...attemptLink(attempt.id)} className={linkClass}>
          {attempt.lessonTitle}, {formatDateTime(attempt.submittedAt)}
        </Link>
        {attempt.isLatest && <span className="ml-2 text-xs text-ink-muted">Gần nhất của bài</span>}
      </div>
      <p className="shrink-0 text-ink-soft">
        Đúng {attempt.correctCount}/{attempt.totalCount} ({attempt.scorePercent}%) · {attempt.passed ? 'Đạt' : 'Chưa đạt'}
      </p>
    </li>
  );
}

function LearnerDetails({ data }: { data: LearnerProgress }) {
  const { learner } = data;
  return (
    <>
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold text-ink break-words">{learner.displayName}</h1>
          <p className="text-sm text-ink-muted break-all">{learner.email}</p>
          <p className="text-ink-soft break-words">{data.courseTitle}</p>
        </div>
        <Card className="p-4 space-y-2 text-sm text-ink-soft">
          <p>
            Đã xong {learner.completedLessons}/{learner.totalLessons} bài ({learner.progressPercent}%)
          </p>
          <ProgressBar value={learner.progressPercent} />
          <p>{learner.lastActivityAt ? `Học gần nhất: ${formatDateTime(learner.lastActivityAt)}` : 'Chưa học'}</p>
          <p>Ghi danh: {formatDateTime(learner.enrolledAt)}</p>
        </Card>
      </div>

      <Section id="weak-heading" title={`Còn yếu (${data.weakTotal})`}>
        <p className="text-sm text-ink-muted">
          Còn sai ở lần làm gần nhất của mỗi quiz. Số lần sai tính cả các lần làm trước.
        </p>
        {data.weakWords.length === 0 ? (
          <EmptyCard pose={data.attemptTotal === 0 ? undefined : 'happy'}>
            {data.attemptTotal === 0 ? 'Chưa làm quiz nào.' : 'Không còn yếu từ nào.'}
          </EmptyCard>
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {data.weakWords.map((item) => (
                <li
                  key={`${item.isQuestion}:${item.text}`}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 text-sm"
                >
                  <WeakItemText item={item} language={data.language} />
                  <p className="shrink-0 text-ink-soft">Đã sai {item.wrongCount} lần</p>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {data.weakTotal > data.weakWords.length && (
          <p className="text-sm text-ink-muted">
            Đang hiện {data.weakWords.length}/{data.weakTotal} mục.
          </p>
        )}
      </Section>

      <Section id="lessons-heading" title="Các bài học">
        {data.lessons.length === 0 ? (
          <EmptyCard>Khóa học chưa có bài nào.</EmptyCard>
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {data.lessons.map((lesson) => (
                <LessonRow key={lesson.lessonId} lesson={lesson} />
              ))}
            </ul>
          </Card>
        )}
      </Section>

      <Section id="attempts-heading" title="Các lần làm gần đây">
        {data.recentAttempts.length === 0 ? (
          <EmptyCard pose="sleepy">Chưa làm quiz nào.</EmptyCard>
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {data.recentAttempts.map((attempt) => (
                <AttemptRow key={attempt.id} attempt={attempt} />
              ))}
            </ul>
          </Card>
        )}
        {data.attemptTotal > data.recentAttempts.length && (
          <p className="text-sm text-ink-muted">
            Đang hiện {data.recentAttempts.length} lần gần nhất trong tổng {data.attemptTotal} lần.
          </p>
        )}
      </Section>
    </>
  );
}

/** One learner of a class. `?attempt=` opens one of their attempts. */
export function LearnerProgressPage() {
  const params = useParams();
  const courseId = params.courseId!;
  const userId = params.userId!;
  const [searchParams, setSearchParams] = useSearchParams();
  const attemptId = searchParams.get('attempt');
  const navigate = useNavigate();
  const location = useLocation();
  const isGoingBack = useRef(false);
  useEffect(() => {
    isGoingBack.current = false;
  }, [location]);
  const query = useQuery({
    queryKey: ['manage-learner-progress', courseId, userId],
    queryFn: () => apiClient.getLearnerProgress(courseId, userId),
  });

  const data = shownData(query);

  // Closing leaves no trace in the history, so one Back is enough to return to the class.
  const closeAttempt = () => {
    if (!location.state?.openedFromPage) {
      setSearchParams({}, { replace: true, preventScrollReset: true });
      return;
    }
    // Going back takes a moment: a second Escape or click must not go back twice.
    if (isGoingBack.current) return;
    isGoingBack.current = true;
    navigate(-1);
  };

  return (
    <>
      <div className="w-full max-w-4xl px-4 sm:px-6 py-6 space-y-8">
        <Link
          to={`/manage/courses/${courseId}/learners`}
          className="inline-flex min-h-11 items-center gap-1.5 py-1 text-sm md:min-h-0 text-ink-soft hover:underline rounded"
        >
          <ArrowLeft className="w-4 h-4" /> Học viên của khóa
        </Link>
        <QueryStatus
          query={query}
          loading="Đang tải tiến độ của người học..."
          fallback="Không tải được tiến độ của người học."
          notFound="Không tìm thấy người học này trong khóa học."
        />
        {data && <LearnerDetails data={data} />}
      </div>

      {/* Outside the block above: its space-y margin would push the backdrop down. */}
      <Modal open={Boolean(attemptId)} onClose={closeAttempt} title="Chi tiết lần làm">
        {attemptId && <AttemptDetail courseId={courseId} userId={userId} attemptId={attemptId} />}
      </Modal>
    </>
  );
}
