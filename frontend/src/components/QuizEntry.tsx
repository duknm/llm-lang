// LỊCH SỬ THAY ĐỔI
// 2026-12-30: bài về nhà đến hạn mà chưa trả lời câu nào thì báo đã đến hạn nộp
// 2026-12-29: tạo file (tách từ QuizIntro) để trang bài về nhà dùng chung; bài dở không giới hạn giờ, hạn nộp cắt ngang

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { LinkProps } from 'react-router-dom';
import { useMutationState } from '@tanstack/react-query';
import { QuizClock } from '@/components/QuizClock';
import { StatusText } from '@/components/StatusText';
import { Button, buttonClass } from '@/components/ui/primitives';
import { countAnswers, earliest, isHeldElsewhere, isFirstLateVisit, quizDraftKey, readQuizDraft, removeQuizDraft } from '@/lib/quizDraft';
import { submitErrorText, submitQuizKey } from '@/lib/quizSource';
import type { QuizClosing } from '@/lib/quizSource';

/** The tab that has the attempt open submits it when the time is over. How long to leave it alone. */
const OTHER_TAB_MS = 5000;

/**
 * How the attempt at a quiz stands, and the way to it. An attempt under way is only read here, never taken over: another
 * tab may have it open. When its time is over, this leads to the quiz page, which submits it.
 */
export function QuizEntry({
  quizId,
  userId,
  questionCount,
  link,
  startLabel,
  closing = null,
  onChanged,
}: {
  /** See `QuizSource.id`. */
  quizId: string;
  /** Whose attempt it is: people may share a browser. */
  userId: string;
  questionCount: number;
  /** To the quiz page. */
  link: Pick<LinkProps, 'to' | 'state'>;
  /** Of the button for a new attempt; null when none may be started. */
  startLabel: string | null;
  closing?: QuizClosing | null;
  /** Called when another tab has finished the attempt. */
  onChanged: () => void;
}) {
  const navigate = useNavigate();
  const draftKey = quizDraftKey(userId, quizId);
  const look = () => readQuizDraft(draftKey);
  const [draft, setDraft] = useState(look);
  const endOf = (seen: typeof draft) => seen && earliest(seen.deadline, closing?.at ?? null);
  const end = endOf(draft);
  const isOver = end !== null && end <= Date.now();
  /** Of the attempt whose time is over, and that no other tab is about to submit. */
  const [settledEnd, setSettledEnd] = useState<number | null>(null);
  const [ranOutBlank, setRanOutBlank] = useState(false);
  const isElsewhere = draft !== null && isHeldElsewhere(draft);

  const submissions = useMutationState({
    filters: { mutationKey: submitQuizKey(quizId) },
    select: ({ state }) => ({ status: state.status, error: state.error }),
  });
  const isSending = submissions.some(({ status }) => status === 'pending');
  const lastSubmission = submissions[submissions.length - 1];
  const hasFailed = lastSubmission?.status === 'error' && !isElsewhere;

  useEffect(() => {
    if (!isSending) setDraft(look());
  }, [isSending]);

  useEffect(() => {
    // Said about the attempt before.
    if (draft || isSending) setRanOutBlank(false);
  }, [draft?.code, end, isSending]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== draftKey && e.key !== null) return;
      const now = look();
      setDraft(now);
      if (!now) onChanged();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  });

  const settle = () => {
    const now = look();
    if (!now) {
      setDraft(now);
      if (isElsewhere) onChanged();
      return;
    }
    // A blank attempt can still be on its way: the learner may have submitted it by hand.
    if (!now.sent && countAnswers(now.answers) === 0) {
      removeQuizDraft(draftKey);
      setRanOutBlank(true);
      setDraft(look());
      return;
    }
    const nowEnd = endOf(now);
    setSettledEnd(nowEnd);
    const visit = closing && nowEnd === closing.at ? closing.dueAt : nowEnd!;
    if (!now.sent && isFirstLateVisit(draftKey, visit)) navigate(link.to, { state: link.state });
  };
  useEffect(() => {
    if (!isOver || isSending) return;
    if (!isElsewhere) return settle();
    const timer = setTimeout(settle, OTHER_TAB_MS);
    return () => clearTimeout(timer);
  }, [isOver, isSending, isElsewhere, end]);

  const startOver = () => {
    if (!window.confirm('Bỏ những câu đã trả lời và làm lại từ đầu?')) return;
    removeQuizDraft(draftKey);
    navigate(link.to, { state: link.state });
  };
  const action = (label: string) => (
    <Link {...link} className={buttonClass('primary', 'lg')}>
      {label}
    </Link>
  );

  return (
    <>
      {ranOutBlank && (
        <StatusText tone="warning" role="alert">
          {closing !== null && closing.at <= Date.now() ? 'Đã đến hạn nộp' : 'Đã hết giờ'}, bạn chưa trả lời câu nào nên bài không được nộp.
        </StatusText>
      )}

      {hasFailed && (
        <StatusText tone="danger" role="alert">
          {submitErrorText(lastSubmission.error, 'Không nộp được bài.')}{' '}
          {draft ? 'Câu trả lời của bạn vẫn được giữ.' : 'Câu trả lời lần đó không còn, bạn cần làm lại.'}
        </StatusText>
      )}

      {isSending ? (
        <p role="status" className="text-sm font-medium text-ink">
          Đang nộp bài...
        </p>
      ) : draft && isOver ? (
        settledEnd === end ? (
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
      ) : draft && draft.deadline === null ? (
        <>
          <p className="text-sm text-ink-soft">
            Đang làm dở, đã trả lời {Math.min(countAnswers(draft.answers), questionCount)}/{questionCount} câu.
          </p>
          <div className="flex flex-wrap gap-2">
            {action('Làm tiếp')}
            <Button size="lg" variant="outline" onClick={startOver}>
              Làm lại từ đầu
            </Button>
          </div>
        </>
      ) : draft ? (
        <>
          <p className="text-sm text-ink-soft">Bạn có bài đang làm dở. Đồng hồ vẫn chạy, hết giờ bài được tự nộp.</p>
          <div className="flex flex-wrap items-center gap-3">
            {action('Làm tiếp')}
            <QuizClock deadline={end!} isResumed={false} onExpire={() => setDraft(look())} />
          </div>
        </>
      ) : (
        startLabel !== null && action(startLabel)
      )}
    </>
  );
}
