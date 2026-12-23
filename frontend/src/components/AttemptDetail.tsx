// LỊCH SỬ THAY ĐỔI
// 2026-12-24: 403 và 404 thì không giữ dữ liệu cũ
// 2026-12-23: danh sách câu nhận focus để cuộn được bằng bàn phím
// 2026-12-23: tạo file

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { apiClient } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { cn, formatDateTime, languageTextProps } from '@/lib/utils';
import type { Language, LearnerAnswer } from '@/types/api';

/** Only the prompt was copied when the learner submitted, so the answers shown are always those of today. */
function CorrectAnswers({ answer, language }: { answer: LearnerAnswer; language: Language | null }) {
  if (answer.questionState === 'Deleted') {
    return <p className="text-slate-500 dark:text-slate-400">Câu này đã bị xóa sau lần làm, nên không còn đáp án.</p>;
  }
  if (answer.questionState === 'PromptChanged') {
    return (
      <p className="text-slate-500 dark:text-slate-400">Đề của câu này đã được sửa sau lần làm, nên không hiện đáp án.</p>
    );
  }
  const isEdited = answer.questionState === 'Edited';
  return (
    <>
      <p className="break-words text-slate-700 dark:text-slate-300">
        {isEdited ? 'Đáp án hiện tại' : 'Đáp án đúng'}:{' '}
        <strong {...languageTextProps(language)}>{answer.currentAnswers.join(' / ')}</strong>
      </p>
      {isEdited && (
        <p className="text-amber-800 dark:text-amber-200">
          Câu này đã thay đổi sau lần làm, đáp án lúc đó có thể khác.
        </p>
      )}
    </>
  );
}

function AnswerItem({ answer, language }: { answer: LearnerAnswer; language: Language | null }) {
  const Icon = answer.isCorrect ? CheckCircle2 : XCircle;
  return (
    <li className="space-y-1.5 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm">
      <p
        className={cn(
          'flex items-center gap-1.5 font-semibold',
          answer.isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
        )}
      >
        <Icon className="w-4 h-4 shrink-0" /> {answer.isCorrect ? 'Đúng' : 'Sai'}
      </p>
      <p {...languageTextProps(language)} className="font-medium text-slate-900 dark:text-white whitespace-pre-line break-words">
        {answer.prompt}
      </p>
      {/* Generated listening questions all have the same prompt: only the word tells them apart. */}
      {answer.wordText && (
        <p className="break-words text-slate-700 dark:text-slate-300">
          Từ được hỏi:{' '}
          <strong {...languageTextProps(language)} className="text-base text-indigo-700 dark:text-indigo-300">
            {answer.wordText}
          </strong>
        </p>
      )}
      <p className="break-words text-slate-700 dark:text-slate-300">
        Đã trả lời:{' '}
        {answer.givenAnswer.trim() ? (
          <strong {...languageTextProps(language)}>{answer.givenAnswer}</strong>
        ) : (
          <em>(bỏ trống)</em>
        )}
      </p>
      <CorrectAnswers answer={answer} language={language} />
    </li>
  );
}

/** Every answer of one attempt. */
export function AttemptDetail({ courseId, userId, attemptId }: { courseId: string; userId: string; attemptId: string }) {
  const query = useQuery({
    queryKey: ['manage-learner-attempt', courseId, userId, attemptId],
    queryFn: () => apiClient.getLearnerAttempt(courseId, userId, attemptId),
  });
  const data = shownData(query);

  return (
    <div className="space-y-4">
      <QueryStatus
        query={query}
        loading="Đang tải lần làm..."
        fallback="Không tải được lần làm này."
        notFound="Không tìm thấy lần làm quiz này."
      />
      {data && (
        <>
          <div className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white break-words">{data.attempt.lessonTitle}</p>
            <p>
              {formatDateTime(data.attempt.submittedAt)} · Đúng {data.attempt.correctCount}/
              {data.attempt.totalCount} câu ({data.attempt.scorePercent}%) ·{' '}
              {data.attempt.passed ? 'Đạt' : 'Chưa đạt'}
            </p>
          </div>
          {/* Focusable so that the arrow keys and Page Down scroll the dialog: nothing else in here takes the focus. */}
          <div
            role="region"
            aria-label="Các câu trả lời"
            tabIndex={0}
            className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ul className="space-y-3">
              {data.answers.map((answer, index) => (
                <AnswerItem key={index} answer={answer} language={data.language} />
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
