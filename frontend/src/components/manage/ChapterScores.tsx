// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, tỉ lệ đúng theo chương của cả lớp

import { QueryStatus, shownData } from '@/components/QueryStatus';
import { ProgressBar } from '@/components/ui/primitives';
import { useCourseQuizzes } from '@/lib/exercises';

/** How much of each chapter the class got right. */
export function ChapterScores({ courseId }: { courseId: string }) {
  const query = useCourseQuizzes(courseId);
  const data = shownData(query);
  return (
    <section aria-labelledby="chapter-scores-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="chapter-scores-heading" className="text-lg font-bold text-ink">
          Tỉ lệ đúng theo chương
        </h2>
        <p className="text-sm text-ink-muted">Tính theo lần làm gần nhất của mỗi người ở mỗi quiz.</p>
      </div>
      <QueryStatus
        query={query}
        loading="Đang tải tỉ lệ đúng theo chương..."
        fallback="Không tải được tỉ lệ đúng theo chương."
        notFound="Không tìm thấy kết quả quiz của khóa học."
      />
      {data?.chapters.length === 0 && (
        <p className="text-sm text-ink-soft">Khi có người làm quiz, tỉ lệ đúng của từng chương sẽ hiện ở đây.</p>
      )}
      {data && data.chapters.length > 0 && (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {data.chapters.map((chapter) => (
            <li
              key={chapter.chapterId}
              className="grid items-center gap-x-6 gap-y-1.5 py-3 text-ink-soft md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
            >
              <div className="min-w-0">
                <h3 className="break-words font-semibold text-ink">{chapter.title}</h3>
                <p className="text-xs text-ink-muted">{chapter.attemptedLearners} người đã làm</p>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <ProgressBar value={chapter.correctPercent} className="flex-1" />
                <span className="w-10 shrink-0 text-right font-semibold text-ink">{chapter.correctPercent}%</span>{' '}
                <span className="w-32 shrink-0 whitespace-nowrap text-right text-xs text-ink-muted">
                  {chapter.correctCount}/{chapter.totalCount} câu đúng
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
