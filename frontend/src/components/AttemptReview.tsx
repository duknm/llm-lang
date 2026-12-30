// LỊCH SỬ THAY ĐỔI
// 2026-12-30: phần đầu nhận chữ bổ sung, dùng cho bài về nhà chưa mở đáp án hoặc nộp lặp
// 2026-12-29: lưới số câu và cửa sổ từng câu (AttemptQuestions) thay cho danh sách thẻ
// 2026-12-28: tạo file, kết quả từng câu có bộ lọc và bảng số câu (tách từ QuizSection)

import type { ReactNode } from 'react';
import { AttemptQuestions } from '@/components/AttemptQuestions';
import { formatDue } from '@/lib/assignments';
import type { Language, QuizAnswerResult, QuizPassage, QuizQuestion } from '@/types/api';

/** Homework that hides its answers says only the score, and this. */
export const AnswersHidden = ({ openAt }: { openAt: string }) => (
  <p className="rounded-xl border border-dashed border-line-strong px-4 py-3 text-sm text-ink-soft">
    <strong className="text-ink">Đáp án mở lúc {formatDue(openAt)}.</strong> Khi đó bạn xem lại được từng câu đúng hay sai.
  </p>
);

/** What a learner sees after submitting; `children` go above the questions. */
export function AttemptReview({
  questions,
  passages,
  answers,
  results,
  language,
  answersOpenAt,
  children,
}: {
  questions: QuizQuestion[];
  passages: QuizPassage[];
  /** By question id. */
  answers: Record<string, string>;
  results: QuizAnswerResult[];
  language: Language | null;
  /** The questions stay hidden until then. */
  answersOpenAt?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <section aria-label="Kết quả" className="space-y-4">
        {children}
        {answersOpenAt && <AnswersHidden openAt={answersOpenAt} />}
      </section>
      {!answersOpenAt && <AttemptQuestions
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
      />}
    </div>
  );
}
