// LỊCH SỬ THAY ĐỔI
// 2026-12-30: hiện cả hình, không có nút vì nằm trong nhãn của ô
// 2026-12-30: hiện cả khi ô có công thức
// 2026-12-29: ẩn từ xl vì trang soạn quiz đã có khung xem trước; không lẫn vào tên của ô nhập
// 2026-12-28: tạo file

import { MarkedText, hasMarks } from '@/components/MarkedText';

/**
 * Below a field of the quiz editor, once its text holds a mark or a formula: a missing pair is seen at once. From `xl` on the preview
 * next to it shows that. Hidden as text, because inside a label it would become part of the name of the field.
 */
export function MarkPreview({ text }: { text: string }) {
  if (!hasMarks(text)) return null;
  return (
    <span aria-hidden="true" className="block xl:hidden whitespace-pre-line break-words rounded-lg bg-raised px-3 py-2 text-sm font-normal text-ink">
      <span className="text-xs text-ink-muted">Người học thấy: </span>
      <MarkedText text={text} isPlain />
    </span>
  );
}
