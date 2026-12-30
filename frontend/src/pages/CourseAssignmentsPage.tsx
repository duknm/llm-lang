// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, bài về nhà của người học trong một khóa

import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AssignmentCards } from '@/components/AssignmentCards';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { buttonClass } from '@/components/ui/primitives';
import { changesOf, isMissed, isToDo, useMyAssignments, useNow, useReloadAt } from '@/lib/assignments';

export function CourseAssignmentsPage() {
  const { slug = '' } = useParams();
  const query = useMyAssignments();
  const now = useNow();
  const loadedAt = query.dataUpdatedAt;
  const mine = shownData(query)?.filter(({ courseSlug }) => courseSlug === slug);
  useReloadAt(query, (mine ?? []).flatMap((assignment) => changesOf(assignment, loadedAt)));

  const groups = [
    { title: 'Cần nộp', items: mine?.filter(isToDo) },
    // The latest first: that is the one to look for.
    { title: 'Đã nộp', items: mine?.filter(({ latest }) => latest).reverse() },
    { title: 'Hết hạn, chưa nộp', items: mine?.filter(isMissed).reverse() },
  ];
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-4 sm:px-6">
      <div>
        <Link to={`/courses/${slug}`} className={buttonClass('ghost', 'lg', '-ml-3 px-3')}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Về khóa học
        </Link>
        <h1 className="text-2xl font-bold text-ink">Bài tập</h1>
        {mine?.[0] && <p className="break-words text-ink-soft">{mine[0].courseTitle}</p>}
      </div>
      <QueryStatus
        query={query}
        loading="Đang tải bài tập..."
        fallback="Không tải được bài tập."
        notFound="Máy chủ đang cập nhật, chưa xem được bài tập. Vui lòng thử lại sau ít phút."
      />
      {mine?.length === 0 && <EmptyCard pose="sleepy">Bạn chưa được giao bài tập nào trong khóa này.</EmptyCard>}
      {groups.map(
        ({ title, items }) =>
          items &&
          items.length > 0 && (
            <section key={title} aria-label={title} className="space-y-3">
              <h2 className="text-lg font-bold text-ink">
                {title} ({items.length})
              </h2>
              <AssignmentCards assignments={items} loadedAt={loadedAt} now={now} />
            </section>
          )
      )}
    </div>
  );
}
