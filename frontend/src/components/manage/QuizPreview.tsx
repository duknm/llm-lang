// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, xem câu hỏi và đáp án của quiz ở tab Nội dung

import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { apiClient } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { MarkedText } from '@/components/MarkedText';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuizPassageText } from '@/components/QuizPassageText';
import { optionLetter } from '@/components/QuizQuestionField';
import { groupByPassage, questionRange } from '@/lib/quizPassages';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language, ManageQuizQuestion } from '@/types/api';

function Question({ question, number, language }: { question: ManageQuizQuestion; number: number; language: Language | null }) {
  const textProps = languageTextProps(language);
  return (
    <li className="space-y-2 border-t border-line py-4 text-sm">
      <p {...textProps} className="whitespace-pre-line break-words font-medium text-ink">
        <span className="text-ink-muted">Câu {number}.</span> <MarkedText text={question.prompt} />
      </p>
      {question.audioText && (
        <p className="break-words text-ink-soft">
          Đọc thành tiếng: <span {...textProps}>{question.audioText}</span>
        </p>
      )}
      {question.type === 'SingleChoice' ? (
        <ul className="grid gap-x-4 gap-y-1 xl:grid-cols-2">
          {question.options.map((option, index) => {
            const isCorrect = question.answers.includes(option);
            return (
              <li key={index} className={cn('flex min-w-0 items-start gap-1.5', isCorrect ? 'font-semibold text-success' : 'text-ink-soft')}>
                {optionLetter(index)}.{' '}
                <span {...textProps} className="min-w-0 break-words">
                  <MarkedText text={option} />
                </span>
                {isCorrect && (
                  <>
                    <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="sr-only">(đáp án đúng)</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="break-words font-semibold text-success">
          Đáp án: <span {...textProps}>{question.answers.join(' / ')}</span>
        </p>
      )}
      {question.explanation && (
        <p className="whitespace-pre-line break-words text-ink-soft">
          Giải thích: <MarkedText text={question.explanation} />
        </p>
      )}
    </li>
  );
}

/**
 * The questions of a lesson with their answers, to read. A key of its own: the editor loads its quiz once and must not
 * get a newer `version` from here while something is being typed.
 */
export function QuizPreview({ lessonId, language }: { lessonId: string; language: Language | null }) {
  const query = useQuery({ queryKey: ['manage-quiz-view', lessonId], queryFn: () => apiClient.getManageQuiz(lessonId) });
  const quiz = shownData(query);
  const passages = quiz?.passages ?? [];
  const groups = groupByPassage(quiz?.questions ?? [], (q) => passages.find((p) => p.id === q.passageId) ?? null);

  return (
    <div className="space-y-3">
      <QueryStatus query={query} loading="Đang tải quiz..." fallback="Không tải được quiz." />
      {quiz === null && <EmptyCard>Bài này chưa có quiz.</EmptyCard>}
      {quiz && (
        <p className="text-sm text-ink-muted">
          {quiz.questions.length} câu · đạt từ {quiz.passPercent}%
          {quiz.timeLimitMinutes ? ` · ${quiz.timeLimitMinutes} phút` : ''}
        </p>
      )}
      {groups.map(({ passage, start, items }) => (
        <section key={start} aria-label={passage ? `Bài đọc của ${questionRange(start, items.length)}` : undefined}>
          {passage && (
            <div className="mb-3 rounded-xl border border-line bg-surface p-4">
              <p className="mb-2 text-xs font-semibold text-ink-muted">Bài đọc cho {questionRange(start, items.length)}</p>
              <QuizPassageText passage={passage} language={language} />
            </div>
          )}
          <ol>
            {items.map((question, index) => (
              <Question key={question.id} question={question} number={start + index + 1} language={language} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
