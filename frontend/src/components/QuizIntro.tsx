// LỊCH SỬ THAY ĐỔI
// 2026-12-28: không báo "bài không được nộp" khi tab khác đang nộp một bài trống
// 2026-12-28: nhớ theo từng lượt là đã chờ tab khác xong, đổi câu báo khi tab khác có thể đang nộp, báo lỗi của lần nộp cuối
// 2026-12-28: tạo file, khung giới thiệu quiz ở cuối bài học (bài mới, bài dở, đang nộp, hết giờ)

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutationState } from '@tanstack/react-query';
import { ListChecks } from 'lucide-react';
import { getUserErrorMessage } from '@/api/client';
import { QuizClock } from '@/components/QuizClock';
import { StatusText } from '@/components/StatusText';
import { buttonClass } from '@/components/ui/primitives';
import { quizLink, submitQuizKey } from '@/lib/lessonQuiz';
import { isHeldElsewhere, isFirstLateVisit, quizDraftKey, readQuizDraft, removeQuizDraft } from '@/lib/quizDraft';
import type { LessonQuiz } from '@/types/api';

/** The tab that has the attempt open submits it when the time is over. How long to leave it alone. */
const OTHER_TAB_MS = 5000;

/**
 * The quiz of a lesson, as the lesson shows it. An attempt under way is only read here, never taken over: another tab
 * may have it open. When its time is over, this leads to the quiz page, which submits it.
 */
export function QuizIntro({
  lessonId,
  userId,
  summary,
  onLessonChanged,
}: {
  lessonId: string;
  /** Whose attempt it is: people may share a browser. */
  userId: string;
  summary: LessonQuiz;
  /** Called when another tab has finished the attempt. */
  onLessonChanged: () => void;
}) {
  const navigate = useNavigate();
  const draftKey = quizDraftKey(userId, lessonId);
  const look = () => {
    const draft = readQuizDraft(draftKey);
    return { draft, isOver: draft !== null && draft.deadline <= Date.now() };
  };
  const [{ draft, isOver }, setSeen] = useState(look);
  /** Of the attempt whose time is over, and that no other tab is about to submit. */
  const [settledDeadline, setSettledDeadline] = useState<number | null>(null);
  const [ranOutBlank, setRanOutBlank] = useState(false);
  const isElsewhere = draft !== null && isHeldElsewhere(draft);

  const submissions = useMutationState({
    filters: { mutationKey: submitQuizKey(lessonId) },
    select: ({ state }) => ({ status: state.status, error: state.error }),
  });
  const isSending = submissions.some(({ status }) => status === 'pending');
  const lastSubmission = submissions[submissions.length - 1];
  const hasFailed = lastSubmission?.status === 'error' && !isElsewhere;

  useEffect(() => {
    if (!isSending) setSeen(look());
  }, [isSending]);

  useEffect(() => {
    // Said about the attempt before.
    if (draft || isSending) setRanOutBlank(false);
  }, [draft?.deadline, isSending]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== draftKey && e.key !== null) return;
      const now = look();
      setSeen(now);
      if (!now.draft) onLessonChanged();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  });

  const settle = () => {
    const now = look();
    if (!now.draft) {
      setSeen(now);
      if (isElsewhere) onLessonChanged();
      return;
    }
    // A blank attempt can still be on its way: the learner may have submitted it by hand.
    if (!now.draft.sent && Object.values(now.draft.answers).every((answer) => !answer.trim())) {
      removeQuizDraft(draftKey);
      setRanOutBlank(true);
      setSeen(look());
      return;
    }
    setSettledDeadline(now.draft.deadline);
    const { to, state } = quizLink(lessonId);
    if (!now.draft.sent && isFirstLateVisit(draftKey, now.draft.deadline)) navigate(to, { state });
  };
  useEffect(() => {
    if (!isOver || isSending) return;
    if (!isElsewhere) return settle();
    const timer = setTimeout(settle, OTHER_TAB_MS);
    return () => clearTimeout(timer);
  }, [isOver, isSending, isElsewhere, draft?.deadline]);

  const limit = summary.timeLimitMinutes ?? null;
  const action = (label: string) => (
    <Link {...quizLink(lessonId)} className={buttonClass('primary', 'lg')}>
      {label}
    </Link>
  );

  return (
    <section aria-labelledby="quiz-heading" className="space-y-3 rounded-xl border border-line bg-raised p-4 sm:p-5">
      <div className="space-y-1">
        <h2 id="quiz-heading" className="flex items-center gap-2 text-xl font-bold text-ink">
          <ListChecks aria-hidden="true" className="w-5 h-5 text-accent-text" /> Quiz cuối bài
        </h2>
        <p className="text-sm text-ink-soft">
          {summary.questionCount} câu · Đạt từ {summary.passPercent}%{limit !== null && ` · ${limit} phút`}
          {summary.bestScorePercent !== null && ` · Điểm cao nhất của bạn: ${summary.bestScorePercent}%`}
        </p>
      </div>

      {ranOutBlank && (
        <StatusText tone="warning" role="alert">
          Đã hết giờ, bạn chưa trả lời câu nào nên bài không được nộp.
        </StatusText>
      )}

      {hasFailed && (
        <StatusText tone="danger" role="alert">
          {getUserErrorMessage(lastSubmission.error, 'Không nộp được bài.')}{' '}
          {draft ? 'Câu trả lời của bạn vẫn được giữ.' : 'Câu trả lời lần đó không còn, bạn cần làm lại.'}
        </StatusText>
      )}

      {isSending ? (
        <p role="status" className="text-sm font-medium text-ink">
          Đang nộp bài...
        </p>
      ) : draft && isOver ? (
        settledDeadline === draft.deadline ? (
          <>
            <StatusText tone="warning" role="status">
              {isElsewhere
                ? 'Bài đã hết giờ và chưa thấy kết quả. Nếu tab khác đang nộp, hãy đợi tab đó xong rồi mới nộp lại.'
                : 'Bài đã hết giờ nhưng chưa nộp được.'}
            </StatusText>
            {action('Nộp lại')}
          </>
        ) : (
          <p role="status" className="text-sm text-ink-soft">
            Đã hết giờ. Đang kiểm tra bài làm...
          </p>
        )
      ) : draft ? (
        <>
          <p className="text-sm text-ink-soft">Bạn có bài đang làm dở. Đồng hồ vẫn chạy, hết giờ bài được tự nộp.</p>
          <div className="flex flex-wrap items-center gap-3">
            {action('Làm tiếp')}
            <QuizClock deadline={draft.deadline} isResumed={false} onExpire={() => setSeen(look())} />
          </div>
        </>
      ) : (
        action('Làm quiz')
      )}
    </section>
  );
}
