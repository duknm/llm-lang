// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lưới số câu và cửa sổ từng câu (AttemptQuestions) thay cho danh sách thẻ
// 2026-12-28: tạo file, kết quả từng câu có bộ lọc và bảng số câu (tách từ QuizSection)

import type { ReactNode } from 'react';
import { AttemptQuestions } from '@/components/AttemptQuestions';
import type { Language, QuizAnswerResult, QuizPassage, QuizQuestion } from '@/types/api';

/** What a learner sees after submitting; `children` go above the questions. */
export function AttemptReview({
  questions,
  passages,
  answers,
  results,
  language,
  children,
}: {
  questions: QuizQuestion[];
  passages: QuizPassage[];
  /** By question id. */
  answers: Record<string, string>;
  results: QuizAnswerResult[];
  language: Language | null;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <section aria-label="Kết quả" className="space-y-4">
        {children}
      </section>
      <AttemptQuestions
        isOwn
        language={language}
        questions={questions.map((question) => {
          const givenAnswer = answers[question.id] ?? '';
          const result = results.find((r) => r.questionId === question.id);
          return {
            id: question.id,
            state: result ? (result.isCorrect ? 'correct' : givenAnswer.trim() ? 'wrong' : 'skipped') : null,
            prompt: question.prompt,
            givenAnswer,
            correctAnswers: result?.correctAnswers ?? null,
            options: question.options,
            passage: passages.find((p) => p.id === question.passageId),
            explanation: result?.explanation,
            audioText: question.audioText,
          };
        })}
      />
    </div>
  );
}
