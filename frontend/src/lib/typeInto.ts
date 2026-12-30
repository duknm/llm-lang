// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, chuyển từ FormulaBar; ô đang ẩn thì không gõ nhầm sang ô khác

export type TextField = HTMLInputElement | HTMLTextAreaElement;

/** Replaces a part of the text as if it was typed, so that Ctrl+Z takes it back and React hears about it. */
export function typeInto(field: TextField, from: number, to: number, text: string): void {
  field.focus();
  field.setSelectionRange(from, to);
  // Deprecated, but nothing else keeps the undo history of a field. It types into whatever has the focus, which a field
  // that is hidden did not get.
  if (document.activeElement === field && document.execCommand?.('insertText', false, text)) return;
  field.setRangeText(text, from, to, 'end');
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
