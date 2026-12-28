// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

import { MarkedText, hasMarks } from '@/components/MarkedText';

/** Below a field of the quiz editor, once its text holds a mark: a missing pair is seen at once. */
export function MarkPreview({ text }: { text: string }) {
  if (!hasMarks(text)) return null;
  return (
    <span className="block whitespace-pre-line break-words rounded-lg bg-raised px-3 py-2 text-sm font-normal text-ink">
      <span className="text-xs text-ink-muted">Người học thấy: </span>
      <MarkedText text={text} />
    </span>
  );
}
