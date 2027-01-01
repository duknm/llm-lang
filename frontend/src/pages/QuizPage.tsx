// LỊCH SỬ THAY ĐỔI
// 2026-12-31: truyền vai trò vào lessonQuizSource
// 2026-12-30: phần chạy quiz chuyển sang QuizRunner
// 2026-12-28: mở lại trang thì quên các lần nộp lỗi trước
// 2026-12-28: tạo file, trang làm quiz riêng (tách từ QuizSection)

import { Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient, isAccessLost } from '@/api/client';
import { LessonLoadError } from '@/components/LessonLoadError';
import { QuizRunner } from '@/components/QuizRunner';
import { QuizTopBar } from '@/components/QuizTopBar';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { lessonQuizSource, useLeaveQuiz, useLessonRefresh } from '@/lib/lessonQuiz';
import { useSubmissionNews } from '@/lib/quizSource';

/** Has no header or menu of the site: only the quiz. */
export function QuizPage() {
  const { id = '' } = useParams();
  return <LessonQuizPage key={id} lessonId={id} />;
}

function LessonQuizPage({ lessonId }: { lessonId: string }) {
  const { user } = useAuth();
  const leave = useLeaveQuiz(`/lessons/${lessonId}`);
  const refreshLesson = useLessonRefresh(lessonId);
  const isBeingSent = useSubmissionNews(lessonId);

  const { data: lesson, isPending, error, refetch } = useQuery({
    queryKey: ['lesson', lessonId],
    queryFn: () => apiClient.getLesson(lessonId),
    enabled: !isBeingSent,
  });

  // The lesson says "Đang nộp bài..." and then shows the score.
  if (isBeingSent) return <Navigate to={`/lessons/${lessonId}`} replace />;

  if (isPending) {
    return (
      <>
        <QuizTopBar title="Quiz cuối bài" onExit={leave} />
        <p role="status" className="py-16 text-center text-sm text-ink-muted">
          Đang tải quiz...
        </p>
      </>
    );
  }

  // As in the lesson: a failed background reload keeps the attempt, unless the lesson is no longer accessible.
  if (!lesson || isAccessLost(error)) return <LessonLoadError error={error} onRetry={() => void refetch()} />;

  if (!lesson.quiz) {
    return (
      <>
        <QuizTopBar title={lesson.title} />
        <main className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
          <p role="alert" className="text-ink">
            Bài này không có quiz, hoặc quiz đã bị xóa.
          </p>
          <Button size="lg" onClick={leave}>
            Về bài học
          </Button>
        </main>
      </>
    );
  }

  return (
    <QuizRunner
      source={lessonQuizSource(lesson, user?.role)}
      summary={lesson.quiz}
      userId={user?.id ?? ''}
      onLeave={leave}
      onChanged={refreshLesson}
    />
  );
}
