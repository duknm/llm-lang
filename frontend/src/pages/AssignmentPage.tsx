// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, trang một bài về nhà của người học, trước khi làm

import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { DueBadge, SubmittedNote } from '@/components/AssignmentCards';
import { AssignmentFacts, AssignmentNote } from '@/components/AssignmentFacts';
import { AssignmentLoadError } from '@/components/AssignmentLoadError';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuizEntry } from '@/components/QuizEntry';
import { StatusText } from '@/components/StatusText';
import { Card, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import {
  assignmentQuizId,
  canStart,
  changesOf,
  cutNote,
  formatDue,
  hasArrived,
  isToDo,
  refreshMyAssignments,
  useClosing,
  useMyAssignment,
  useNow,
  useReloadAt,
} from '@/lib/assignments';
import { FROM_QUIZ_LINK } from '@/lib/lessonQuiz';
import { quizDraftKey, readQuizDraft, removeQuizDraft } from '@/lib/quizDraft';
import type { MyAssignment } from '@/types/api';

export function AssignmentPage() {
  const { id = '' } = useParams();
  return <AssignmentLoader key={id} id={id} />;
}

function AssignmentLoader({ id }: { id: string }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const query = useMyAssignment(id);
  const assignment = shownData(query);
  useReloadAt(query, assignment ? changesOf(assignment, query.dataUpdatedAt) : []);

  if (query.isPending) {
    return (
      <p role="status" className="py-16 text-center text-sm text-ink-muted">
        Đang tải bài tập...
      </p>
    );
  }
  if (!assignment) {
    return (
      <AssignmentLoadError
        error={query.error}
        onRetry={() => void query.refetch()}
        draftKey={quizDraftKey(userId, assignmentQuizId(id))}
      />
    );
  }
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-4 sm:px-6">
      <QueryStatus query={query} loading="" fallback="Không tải được bài tập." />
      <AssignmentDetails assignment={assignment} loadedAt={query.dataUpdatedAt} userId={userId} />
    </div>
  );
}

function AssignmentDetails({ assignment, loadedAt, userId }: { assignment: MyAssignment; loadedAt: number; userId: string }) {
  const queryClient = useQueryClient();
  const now = useNow();
  const closing = useClosing(assignment, loadedAt);
  const { id, latest, refusalCode } = assignment;
  const draftKey = quizDraftKey(userId, assignmentQuizId(id));
  // Before the entry below reads it. Doing it twice changes nothing.
  if (hasArrived(draftKey, assignment)) removeQuizDraft(draftKey);
  const cut = canStart(assignment) ? cutNote(assignment) : undefined;

  return (
    <>
      <div className="space-y-2">
        <Link to={`/courses/${assignment.courseSlug}/assignments`} className={buttonClass('ghost', 'lg', '-ml-3 px-3')}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Bài tập của khóa
        </Link>
        <div>
          <h1 className="break-words text-2xl font-bold text-ink">{assignment.title}</h1>
          <p className="break-words text-sm text-ink-soft">{assignment.courseTitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="font-semibold text-ink">Hạn nộp: {formatDue(assignment.dueAt)}</p>
          {isToDo(assignment) && <DueBadge assignment={assignment} loadedAt={loadedAt} now={now} />}
        </div>
      </div>

      {assignment.note && <AssignmentNote note={assignment.note} />}

      {latest && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="font-semibold text-ink">
              Lần gần nhất: đúng {latest.correctCount}/{latest.totalCount} câu ({latest.scorePercent}%)
            </p>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-soft">
              Nộp lúc {formatDue(latest.submittedAt)} <SubmittedNote assignment={assignment} />
            </p>
          </div>
          <Link to={`/assignments/${id}/result`} className={buttonClass('outline', 'lg')}>
            Xem kết quả
          </Link>
        </Card>
      )}

      <section aria-label="Làm bài" className="space-y-3">
        {refusalCode ? (
          <>
            <StatusText tone="warning">
              {refusalCode === 'AttemptsUsedUp'
                ? 'Bạn đã dùng hết số lần làm bài này.'
                : latest
                  ? 'Đã hết hạn nộp, không làm lại được nữa.'
                  : 'Đã hết hạn nộp, bạn chưa nộp bài này.'}
            </StatusText>
            {refusalCode === 'AssignmentClosed' && readQuizDraft(draftKey) && (
              <p className="text-sm text-ink-soft">
                Câu trả lời đang làm dở vẫn được giữ trên máy này. Nếu được gia hạn, bạn làm tiếp được.
              </p>
            )}
          </>
        ) : (
          <>
            {cut && <StatusText tone="warning">{cut}</StatusText>}
            <QuizEntry
              // A new attempt has arrived, also from another device.
              key={assignment.attemptCount}
              quizId={assignmentQuizId(id)}
              userId={userId}
              questionCount={assignment.questionCount}
              link={{ to: `/assignments/${id}/quiz`, state: FROM_QUIZ_LINK }}
              startLabel={canStart(assignment) ? (latest ? 'Làm lại' : 'Làm bài') : null}
              closing={closing}
              onChanged={() => refreshMyAssignments(queryClient)}
            />
            {!canStart(assignment) && <p className="text-sm text-ink-soft">Đã đến hạn nộp, không bắt đầu lượt mới được nữa.</p>}
          </>
        )}
      </section>

      <AssignmentFacts terms={assignment} />
    </>
  );
}
