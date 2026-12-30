// LỊCH SỬ THAY ĐỔI
// 2026-12-30: ô có công thức nhận cả hình; nhắc khi hình chưa có mô tả
// 2026-12-30: thêm lời nhắc không chặn lưu
// 2026-12-30: ô có dấu và công thức: kèm bản hiện thử, báo công thức viết sai
// 2026-12-29: tạo file, lời báo ngay dưới ô cần sửa của trình soạn quiz

import { useId, useMemo } from 'react';
import type { ReactNode } from 'react';
import { MarkPreview } from '@/components/MarkPreview';
import { StatusText } from '@/components/StatusText';
import { findFormulaProblem } from '@/lib/formulas';
import { findPictureProblem } from '@/lib/pictureUpload';
import type { QuizProblem } from '@/lib/quizForm';

/**
 * Around a field of the quiz editor: names it with `data-field`, so that saving can lead to it, and says below what is
 * wrong with it. Spread the props on the control.
 *
 * With `markedText`, the text of a field that may hold marks, formulas and pictures: also shows how it will look, and
 * warns about a formula that cannot be drawn or a picture without a description. That does not keep the quiz from being
 * saved.
 */
export function FieldProblem({
  field,
  problems = [],
  markedText,
  reminder,
  children,
}: {
  field: string;
  /** All of the open item. */
  problems?: QuizProblem[];
  markedText?: string;
  /** What to check in the field. Like the warning about a formula, it does not keep the quiz from being saved. */
  reminder?: string | null;
  children: (props: {
    'data-field': string;
    'data-takes-inserts'?: true;
    'aria-invalid'?: true;
    'aria-describedby'?: string;
  }) => ReactNode;
}) {
  const id = useId();
  const message = problems.find((problem) => problem.field === field)?.message;
  const textProblem = useMemo(() => {
    if (markedText === undefined) return null;
    const pictureProblem = findPictureProblem(markedText);
    return findFormulaProblem(markedText) ?? (pictureProblem && `${pictureProblem} Đừng để lộ đáp án.`);
  }, [markedText]);
  const warning = reminder ?? textProblem;
  const warningId = `${id}-warning`;
  return (
    <>
      {children({
        'data-field': field,
        ...(markedText !== undefined && { 'data-takes-inserts': true }),
        ...(message && { 'aria-invalid': true }),
        ...((message || warning) && { 'aria-describedby': [message && id, warning && warningId].filter(Boolean).join(' ') }),
      })}
      {message && (
        // Hidden as text: inside a label it would become part of the name, and be read out twice.
        <div id={id} aria-hidden="true">
          <StatusText tone="danger" className="font-normal">
            {message}
          </StatusText>
        </div>
      )}
      {markedText !== undefined && <MarkPreview text={markedText} />}
      {warning && (
        <div id={warningId} aria-hidden="true">
          <StatusText tone="warning" className="font-normal">
            {warning}
          </StatusText>
        </div>
      )}
    </>
  );
}
