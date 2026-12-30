// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nơi trả focus khi đóng do trang gọi quyết định
// 2026-12-29: tạo file, hộp đặt hạn nộp riêng cho một người

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { DueField } from '@/components/manage/DueField';
import { StatusText } from '@/components/StatusText';
import { Button, Modal } from '@/components/ui/primitives';
import { formatDue } from '@/lib/assignments';
import { findDueProblem, quickDues, toDueAt } from '@/lib/dueTime';
import type { Assignment, AssignmentLearner } from '@/types/api';

/** `learner`: someone of the assignment, or who joined the class after the due time and has none yet. */
export type ExtendedLearner = Pick<AssignmentLearner, 'userId' | 'displayName'> & Partial<AssignmentLearner>;

export function ExtendDueDialog({ assignment, learner, onClose, onSaved, onLost, getReturnFocus }: {
  assignment: Assignment;
  learner: ExtendedLearner;
  onClose: () => void;
  onSaved: (message: string) => void;
  /** Without an answer it may have been saved: what is on screen is loaded again. */
  onLost: (error: unknown) => void;
  /** See `Modal`. */
  getReturnFocus: () => HTMLElement | null;
}) {
  const [due, setDue] = useState(() => quickDues()[0].value);
  const save = useMutation({
    mutationFn: (dueAt: string | null) => apiClient.setAssignmentDue(assignment.id, learner.userId, dueAt),
    onSuccess: (_, dueAt) =>
      onSaved(
        dueAt ? `Đã đặt hạn riêng cho ${learner.displayName}: ${formatDue(dueAt)}.` : `Đã bỏ hạn riêng của ${learner.displayName}.`
      ),
    onError: (error) => onLost(error),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!findDueProblem(due) && !save.isPending) save.mutate(toDueAt(due));
  };

  const { maxAttempts, showAnswersAfterDue } = assignment;
  const isUsedUp = maxAttempts !== null && (learner.attemptCount ?? 0) >= maxAttempts;
  const hasSeenAnswers =
    showAnswersAfterDue && Boolean(learner.submittedAt) && Date.parse(learner.dueAt ?? assignment.dueAt) <= Date.now();
  return (
    <Modal
      open
      onClose={onClose}
      title={`Gia hạn cho ${learner.displayName}`}
      maxWidth="max-w-lg"
      isBusy={save.isPending}
      getReturnFocus={getReturnFocus}
    >
      <form noValidate onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-soft">
          {learner.hasOwnDueAt ? 'Hạn riêng hiện tại' : 'Hạn hiện tại'}: {formatDue(learner.dueAt ?? assignment.dueAt)}
        </p>
        <DueField label="Hạn nộp riêng" value={due} onChange={setDue} />
        {isUsedUp ? (
          <StatusText tone="warning">Người này đã dùng hết số lần làm. Gia hạn chỉ đổi nhãn đúng hạn hay trễ, không cho làm lại.</StatusText>
        ) : (
          hasSeenAnswers && (
            <StatusText tone="warning">Người này đã nộp và có thể đã xem đáp án. Gia hạn thì họ làm lại được.</StatusText>
          )
        )}
        {save.error && (
          <StatusText tone="danger" role="alert">
            {getUserErrorMessage(save.error, 'Không gia hạn được.')}
          </StatusText>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" disabled={save.isPending || findDueProblem(due) !== null}>
            {save.isPending ? 'Đang lưu...' : 'Lưu hạn riêng'}
          </Button>
          {learner.hasOwnDueAt && (
            <Button type="button" size="lg" variant="outline" disabled={save.isPending} onClick={() => save.mutate(null)}>
              Bỏ hạn riêng
            </Button>
          )}
          <Button type="button" size="lg" variant="ghost" disabled={save.isPending} onClick={onClose}>
            Hủy
          </Button>
        </div>
      </form>
    </Modal>
  );
}
