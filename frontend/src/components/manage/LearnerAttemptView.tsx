// LỊCH SỬ THAY ĐỔI
// 2026-12-29: cửa sổ câu có thêm bài đọc, lựa chọn, giải thích và nút nghe
// 2026-12-29: tạo file, trang xem một lần làm của người học (thay cửa sổ AttemptDetail)

import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { AttemptQuestions } from '@/components/AttemptQuestions';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { formatDateTime } from '@/lib/utils';
import type { LearnerAnswer, LearnerAttemptDetail } from '@/types/api';

/** The API sends no options for these two, which does not mean that the answer was typed. */
const hasQuestion = ({ questionState }: LearnerAnswer) => questionState === 'Unchanged' || questionState === 'Edited';

const stateOf = (answer: LearnerAnswer) =>
  answer.isCorrect ? 'correct' : answer.givenAnswer.trim() ? 'wrong' : 'skipped';

export const useLearnerAttempt = (courseId: string, userId: string, attemptId: string | null) =>
  useQuery({
    queryKey: ['manage-learner-attempt', courseId, userId, attemptId],
    queryFn: () => apiClient.getLearnerAttempt(courseId, userId, attemptId!),
    enabled: attemptId !== null,
  });

/** Every answer of one attempt. */
export function LearnerAttemptView({ query }: { query: UseQueryResult<LearnerAttemptDetail> }) {
  const data = shownData(query);
  return (
    <div className="space-y-5">
      <QueryStatus
        query={query}
        loading="Đang tải lần làm..."
        fallback="Không tải được lần làm này."
        notFound="Không tìm thấy lần làm quiz này."
      />
      {data && (
        <>
          <div className="space-y-1">
            <StatusText tone={data.attempt.passed ? 'success' : 'warning'} className="text-base font-semibold">
              {data.attempt.passed ? 'Đạt' : 'Chưa đạt'} · Đúng {data.attempt.correctCount}/{data.attempt.totalCount} câu (
              {data.attempt.scorePercent}%)
            </StatusText>
            <p className="text-sm text-ink-soft">
              Nộp lúc {formatDateTime(data.attempt.submittedAt)}
              {!data.attempt.isLatest && '. Người này đã làm lại quiz sau đó.'}
            </p>
          </div>
          {data.answers.length === 0 ? (
            <EmptyCard>Lần làm này không có câu nào.</EmptyCard>
          ) : (
            <>
              <p className="text-xs text-ink-muted">
                Số câu theo thứ tự hiện tại của quiz, có thể khác lúc người học làm bài.
              </p>
              <AttemptQuestions
                key={data.attempt.id}
                isOwn={false}
                language={data.language}
                questions={data.answers.map((answer, index) => ({
                  id: String(index),
                  state: stateOf(answer),
                  prompt: answer.prompt,
                  givenAnswer: answer.givenAnswer,
                  correctAnswers: answer.currentAnswers,
                  change: answer.questionState,
                  wordText: answer.wordText,
                  options: hasQuestion(answer) ? answer.options : undefined,
                  passage: data.passages?.find((passage) => passage.id === answer.passageId),
                  explanation: answer.explanation,
                  audioText: answer.audioText,
                }))}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
