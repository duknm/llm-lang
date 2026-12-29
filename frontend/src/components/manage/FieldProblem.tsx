// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, lời báo ngay dưới ô cần sửa của trình soạn quiz

import { useId } from 'react';
import type { ReactNode } from 'react';
import { StatusText } from '@/components/StatusText';
import type { QuizProblem } from '@/lib/quizForm';

/**
 * Around a field of the quiz editor: names it with `data-field`, so that saving can lead to it, and says below what is
 * wrong with it. Spread the props on the control.
 */
export function FieldProblem({
  field,
  problems,
  children,
}: {
  field: string;
  /** All of the open item. */
  problems: QuizProblem[];
  children: (props: { 'data-field': string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const message = problems.find((problem) => problem.field === field)?.message;
  return (
    <>
      {children({ 'data-field': field, ...(message && { 'aria-invalid': true, 'aria-describedby': id }) })}
      {message && (
        // Hidden as text: inside a label it would become part of the name, and be read out twice.
        <div id={id} aria-hidden="true">
          <StatusText tone="danger" className="font-normal">
            {message}
          </StatusText>
        </div>
      )}
    </>
  );
}
