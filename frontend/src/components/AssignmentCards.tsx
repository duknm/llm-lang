// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, danh sách bài về nhà của người học, dùng ở trang chủ và trang bài tập của khóa

import { Link } from 'react-router-dom';
import { AlarmClock, CheckCircle2, CircleAlert, Clock, TriangleAlert } from 'lucide-react';
import { ABOVE_COVER, COVERS_CARD } from '@/components/CourseCard';
import { buttonClass } from '@/components/ui/primitives';
import { dueNote, formatDue, isToDo } from '@/lib/assignments';
import { cn } from '@/lib/utils';
import type { MyAssignment } from '@/types/api';

const factsOf = ({ questionCount, timeLimitMinutes }: MyAssignment) =>
  `${questionCount} câu${timeLimitMinutes === null ? '' : ` · ${timeLimitMinutes} phút`}`;

/** Time that is left, or that it is over. Never by color alone. */
export function DueBadge({ assignment, loadedAt, now }: { assignment: MyAssignment; loadedAt: number; now: number }) {
  const { text, isUrgent } = dueNote(assignment, loadedAt, now);
  const Icon = assignment.status === 'Overdue' ? TriangleAlert : isUrgent ? AlarmClock : Clock;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
        isUrgent ? 'border-warning-line bg-warning-soft text-warning' : 'border-line bg-raised text-ink-soft'
      )}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" /> {text}
    </span>
  );
}

/** Whether what was submitted was in time. */
export function SubmittedNote({ assignment }: { assignment: MyAssignment }) {
  const isLate = assignment.status === 'Late';
  const Icon = isLate ? CircleAlert : CheckCircle2;
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', isLate ? 'text-warning' : 'text-success')}>
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" /> {isLate ? 'Nộp trễ' : 'Đúng hạn'}
    </span>
  );
}

function AssignmentCard({ assignment, loadedAt, now, hasCourse, heading: Heading }: {
  assignment: MyAssignment;
  loadedAt: number;
  now: number;
  hasCourse: boolean;
  heading: 'h2' | 'h3';
}) {
  const { id, title, courseTitle, dueAt, latest, answersOpenAt } = assignment;
  return (
    <li className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 hover:bg-raised">
      <div className="min-w-0 flex-1 basis-60">
        <Heading>
          <Link to={`/assignments/${id}`} className={cn('break-words font-semibold text-ink hover:text-accent-text', COVERS_CARD, 'after:rounded-none')}>
            {title}
          </Link>
        </Heading>
        <p className="break-words text-sm text-ink-soft">
          {hasCourse && `${courseTitle} · `}
          {factsOf(assignment)}
        </p>
        <p className="text-sm text-ink-soft">Hạn: {formatDue(dueAt)}</p>
      </div>
      {isToDo(assignment) && <DueBadge assignment={assignment} loadedAt={loadedAt} now={now} />}
      {latest && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <SubmittedNote assignment={assignment} />
          <strong className="text-sm tabular-nums text-ink">{latest.scorePercent}%</strong>
          {answersOpenAt ? (
            <span className="text-xs text-ink-muted">Đáp án mở lúc {formatDue(answersOpenAt)}</span>
          ) : (
            <Link to={`/assignments/${id}/result`} className={buttonClass('outline', 'sm', `h-11 md:h-9 ${ABOVE_COVER}`)}>
              Xem kết quả <span className="sr-only">: {title}</span>
            </Link>
          )}
        </div>
      )}
    </li>
  );
}

export function AssignmentCards({ assignments, loadedAt, now, hasCourse = false, heading = 'h3' }: {
  assignments: MyAssignment[];
  loadedAt: number;
  now: number;
  /** Says which course each one belongs to. */
  hasCourse?: boolean;
  heading?: 'h2' | 'h3';
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
      {assignments.map((assignment) => (
        <AssignmentCard key={assignment.id} {...{ assignment, loadedAt, now, hasCourse, heading }} />
      ))}
    </ul>
  );
}
