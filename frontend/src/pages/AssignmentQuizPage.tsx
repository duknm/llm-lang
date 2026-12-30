// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, làm bài về nhà bằng cùng phần làm quiz của bài học

import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AssignmentLoadError } from '@/components/AssignmentLoadError';
import { shownData } from '@/components/QueryStatus';
import { QuizRunner } from '@/components/QuizRunner';
import { QuizTopBar } from '@/components/QuizTopBar';
import { useAuth } from '@/context/AuthContext';
import {
  assignmentQuizId,
  assignmentQuizSource,
  hasArrived,
  refreshMyAssignments,
  useClosing,
  useMyAssignment,
} from '@/lib/assignments';
import { useLeaveQuiz } from '@/lib/lessonQuiz';
import { quizDraftKey } from '@/lib/quizDraft';
import { useSubmissionNews } from '@/lib/quizSource';
import type { MyAssignment } from '@/types/api';

export function AssignmentQuizPage() {
  const { id = '' } = useParams();
  return <AssignmentQuizLoader key={id} id={id} />;
}

function AssignmentQuizLoader({ id }: { id: string }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const page = `/assignments/${id}`;
  const leave = useLeaveQuiz(page);
  const isBeingSent = useSubmissionNews(assignmentQuizId(id));
  // Loaded again when the learner comes back to this tab: that is how a new due time gets here.
  const query = useMyAssignment(id, !isBeingSent);
  const assignment = shownData(query);

  // That page says "Đang nộp bài..." and then shows the score.
  if (isBeingSent) return <Navigate to={page} replace />;
  if (query.isPending) {
    return (
      <>
        <QuizTopBar title="Bài tập về nhà" onExit={leave} />
        <p role="status" className="py-16 text-center text-sm text-ink-muted">
          Đang tải bài tập...
        </p>
      </>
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
    <AssignmentQuiz
      assignment={assignment}
      loadedAt={query.dataUpdatedAt}
      isLoading={query.isFetching}
      userId={userId}
      onLeave={leave}
    />
  );
}

function AssignmentQuiz({ assignment, loadedAt, isLoading, userId, onLeave }: {
  assignment: MyAssignment;
  loadedAt: number;
  isLoading: boolean;
  userId: string;
  onLeave: () => void;
}) {
  const queryClient = useQueryClient();
  const closing = useClosing(assignment, loadedAt);
  const [changedAt, setChangedAt] = useState(0);
  // Only as the page opens: later on the learner reads a result, or a message about an attempt that was refused.
  const [isArrived] = useState(() => hasArrived(quizDraftKey(userId, assignmentQuizId(assignment.id)), assignment));
  const [isRefused] = useState(assignment.refusalCode !== null);

  const page = `/assignments/${assignment.id}`;
  if (isArrived) return <Navigate to={`${page}/result`} replace />;
  if (isRefused) return <Navigate to={page} replace />;
  return (
    <QuizRunner
      source={assignmentQuizSource(assignment, closing, isLoading && loadedAt < changedAt)}
      summary={assignment}
      userId={userId}
      onLeave={onLeave}
      onChanged={() => {
        setChangedAt(Date.now());
        refreshMyAssignments(queryClient);
      }}
    />
  );
}
