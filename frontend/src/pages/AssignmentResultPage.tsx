// LỊCH SỬ THAY ĐỔI
// 2026-12-31: có câu sai thì dẫn tới Sổ câu sai
// 2026-12-30: tự mở đáp án đúng lúc cả khi máy sai giờ
// 2026-12-29: tạo file, xem lại lần làm gần nhất của một bài về nhà

import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { apiClient } from '@/api/client';
import { AnswersHidden } from '@/components/AttemptReview';
import { AttemptAnswers } from '@/components/manage/LearnerAttemptView';
import { MistakeBookNote } from '@/components/MistakeBookNote';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { assignmentQuizId, deviceTime, formatDue, hasArrived, useMyAssignment, useReloadAt } from '@/lib/assignments';
import { quizDraftKey, removeQuizDraft } from '@/lib/quizDraft';

export function AssignmentResultPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const query = useQuery({ queryKey: ['my-assignment-result', id], queryFn: () => apiClient.getMyAssignmentResult(id) });
  const data = shownData(query);
  useReloadAt(query, data?.answersOpenAt ? [deviceTime(data.answersOpenAt, data, query.dataUpdatedAt)] : []);

  const assignment = shownData(useMyAssignment(id));
  const draftKey = quizDraftKey(user?.id ?? '', assignmentQuizId(id));
  // The page of the quiz leads here when it finds that its draft has arrived. Doing it twice changes nothing.
  if (assignment && hasArrived(draftKey, assignment)) removeQuizDraft(draftKey);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-4 sm:px-6">
      <div>
        <Link to={`/assignments/${id}`} className={buttonClass('ghost', 'lg', '-ml-3 px-3')}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Về bài tập
        </Link>
        <h1 className="break-words text-2xl font-bold text-ink">{data?.attempt.lessonTitle ?? assignment?.title ?? 'Kết quả'}</h1>
      </div>
      <QueryStatus
        query={query}
        loading="Đang tải kết quả..."
        fallback="Không tải được kết quả."
        notFound="Bạn chưa nộp bài này, hoặc bài đã được thu hồi."
      />
      {data && (
        <>
          <div className="space-y-1">
            <StatusText tone={data.attempt.passed ? 'success' : 'warning'} className="text-base font-semibold">
              {data.attempt.passed ? 'Đạt' : 'Chưa đạt'} · Đúng {data.attempt.correctCount}/{data.attempt.totalCount} câu (
              {data.attempt.scorePercent}%)
            </StatusText>
            <p className="text-sm text-ink-soft">Nộp lúc {formatDue(data.attempt.submittedAt)}</p>
            {!data.answersOpenAt && data.attempt.correctCount < data.attempt.totalCount && <MistakeBookNote />}
          </div>
          {data.answersOpenAt ? <AnswersHidden openAt={data.answersOpenAt} /> : <AttemptAnswers data={data} isOwn />}
        </>
      )}
    </div>
  );
}
