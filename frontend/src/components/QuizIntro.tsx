// LỊCH SỬ THAY ĐỔI
// 2026-12-30: phần dùng chung với bài về nhà chuyển sang QuizEntry
// 2026-12-28: không báo "bài không được nộp" khi tab khác đang nộp một bài trống
// 2026-12-28: nhớ theo từng lượt là đã chờ tab khác xong, đổi câu báo khi tab khác có thể đang nộp, báo lỗi của lần nộp cuối
// 2026-12-28: tạo file, khung giới thiệu quiz ở cuối bài học (bài mới, bài dở, đang nộp, hết giờ)


import { ListChecks } from 'lucide-react';
import { QuizEntry } from '@/components/QuizEntry';
import { quizLink } from '@/lib/lessonQuiz';
import type { LessonQuiz } from '@/types/api';

/** The quiz of a lesson, as the lesson shows it. */
export function QuizIntro({
  lessonId,
  userId,
  summary,
  onLessonChanged,
}: {
  lessonId: string;
  userId: string;
  summary: LessonQuiz;
  /** Called when another tab has finished the attempt. */
  onLessonChanged: () => void;
}) {
  const limit = summary.timeLimitMinutes ?? null;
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
      <QuizEntry
        quizId={lessonId}
        userId={userId}
        questionCount={summary.questionCount}
        link={quizLink(lessonId)}
        startLabel="Làm quiz"
        onChanged={onLessonChanged}
      />
    </section>
  );
}
