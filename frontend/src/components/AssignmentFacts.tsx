// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, lời dặn và quy tắc của một bài về nhà, dùng cho trang người học và khung "Học viên sẽ thấy"

import { Card } from '@/components/ui/primitives';
import { formatDue } from '@/lib/assignments';
import type { MyAssignment } from '@/types/api';

/** Plain text with its line breaks, not Markdown. */
export function AssignmentNote({ note }: { note: string }) {
  return (
    <section aria-label="Lời dặn" className="rounded-xl border border-line bg-raised p-4">
      <h2 className="text-sm font-semibold text-ink">Lời dặn</h2>
      <p className="whitespace-pre-line break-words text-ink-soft">{note}</p>
    </section>
  );
}

type Terms = Pick<
  MyAssignment,
  'timeLimitMinutes' | 'maxAttempts' | 'attemptCount' | 'allowLate' | 'answersOpenAt'
> & {
  /** Null while there are no questions yet. */
  questionCount: number | null;
  passPercent: number | null;
  /** Set when the learner cannot do it any more. */
  refusalCode?: MyAssignment['refusalCode'];
};

export function AssignmentFacts({ terms }: { terms: Terms }) {
  const { questionCount, passPercent, timeLimitMinutes, maxAttempts, attemptCount, allowLate, answersOpenAt } = terms;
  const attempts = maxAttempts === null ? 'Không giới hạn' : `Còn ${Math.max(0, maxAttempts - attemptCount)}/${maxAttempts} lần`;
  const facts = [
    { label: 'Số câu', value: questionCount === null ? 'Chưa có đề' : `${questionCount} câu, đạt từ ${passPercent}%` },
    {
      label: 'Thời gian làm',
      value: timeLimitMinutes === null ? 'Không giới hạn' : `${timeLimitMinutes} phút, tính từ lúc bắt đầu`,
    },
    {
      label: 'Số lần làm',
      value: terms.refusalCode ? `Đã làm ${attemptCount}${maxAttempts === null ? '' : `/${maxAttempts}`} lần` : attempts,
    },
    {
      label: 'Nộp trễ',
      value: allowLate ? 'Được nộp trễ một lần, nếu trước hạn bạn chưa nộp lần nào' : 'Không nhận bài sau hạn',
    },
    { label: 'Đáp án', value: answersOpenAt ? `Mở lúc ${formatDue(answersOpenAt)}` : 'Xem được ngay sau khi nộp' },
  ];
  return (
    <Card>
      <dl className="divide-y divide-line px-4">
        {facts.map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-4 py-2.5 text-sm">
            <dt className="shrink-0 text-ink-muted">{label}</dt>
            <dd className="min-w-0 break-words text-right font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
