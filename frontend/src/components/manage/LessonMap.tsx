// LỊCH SỬ THAY ĐỔI
// 2026-12-29: rê chuột thì viền ô đậm lên, bỏ cặp dark:
// 2026-12-29: tạo file, bản đồ bài học của một người học: mỗi chương một hàng, mỗi bài một ô

import { Link } from 'react-router-dom';
import type { LinkProps } from 'react-router-dom';
import { Check, Circle, Minus, X } from 'lucide-react';
import { cn, formatDateTime } from '@/lib/utils';
import type { ChapterWithLessons, LearnerLesson } from '@/types/api';

/** Each looks different also without color. */
const STATES = {
  done: { text: 'Đã xong', className: 'border-success-line bg-success-soft text-success', Icon: Check },
  // Passing its quiz is what completes a lesson, so whoever tried and is not done has not passed yet.
  failed: { text: 'Chưa đạt', className: 'border-danger-line bg-danger-soft text-danger', Icon: X },
  todo: { text: 'Chưa làm quiz', className: 'border-dashed border-line-strong text-ink-soft', Icon: Circle },
  noQuiz: { text: 'Chưa xong, bài không có quiz', className: 'border-dashed border-line-strong text-ink-soft', Icon: Minus },
};

function stateOf(lesson: LearnerLesson): keyof typeof STATES {
  if (lesson.isCompleted) return 'done';
  if (lesson.latestAttemptId) return 'failed';
  return lesson.hasQuiz ? 'todo' : 'noQuiz';
}

const cellClass = 'flex h-12 w-16 flex-col items-center justify-center rounded-lg border text-xs tabular-nums';

/** A cell with an attempt opens the latest one. */
export function LessonMap({ chapters, lessons, linkTo }: {
  chapters: ChapterWithLessons[];
  lessons: LearnerLesson[];
  linkTo: (lesson: LearnerLesson, attemptId: string) => LinkProps & { 'data-place': string };
}) {
  const byId = new Map(lessons.map((lesson) => [lesson.lessonId, lesson]));
  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-soft">
        {Object.values(STATES).map(({ text, className, Icon }) => (
          <li key={text} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('flex h-5 w-5 items-center justify-center rounded border', className)}>
              <Icon className="h-3 w-3" />
            </span>
            {text}
          </li>
        ))}
        <li>Số %: điểm lần làm gần nhất</li>
      </ul>
      {chapters.map((chapter) => {
        // One that is only in the course by now, or only in the progress, comes with the next reload.
        const cells = chapter.lessons.flatMap((lesson) => byId.get(lesson.id) ?? []);
        if (cells.length === 0) return null;
        return (
          <section key={chapter.id} aria-label={chapter.title} className="space-y-1.5">
            <h3 className="break-words text-sm font-semibold text-ink">{chapter.title}</h3>
            <ol className="flex flex-wrap gap-1.5">
              {cells.map((lesson, index) => {
                const { text, className, Icon } = STATES[stateOf(lesson)];
                const { latestAttemptId } = lesson;
                const label = [
                  `Bài ${index + 1}: ${lesson.title}`,
                  text.toLowerCase(),
                  latestAttemptId &&
                    `${lesson.attemptCount} lần làm, cao nhất ${lesson.bestScorePercent}%, gần nhất ${lesson.latestScorePercent}%`,
                  latestAttemptId && lesson.latestAttemptAt && formatDateTime(lesson.latestAttemptAt),
                ].filter(Boolean).join('. ');
                const content = (
                  <>
                    <span className="text-ink-muted">Bài {index + 1}</span>
                    <span className="flex items-center gap-0.5 font-semibold">
                      {latestAttemptId && `${lesson.latestScorePercent}%`}
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  </>
                );
                return (
                  <li key={lesson.lessonId}>
                    {latestAttemptId ? (
                      <Link
                        {...linkTo(lesson, latestAttemptId)}
                        aria-label={label}
                        title={label}
                        className={cn(cellClass, className, 'hover:border-solid hover:border-current')}
                      >
                        {content}
                      </Link>
                    ) : (
                      <div title={label} className={cn(cellClass, className)}>
                        <span className="sr-only">{label}</span>
                        <span aria-hidden="true" className="contents">{content}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
