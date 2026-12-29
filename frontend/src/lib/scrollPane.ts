// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, đưa dòng đang chọn vào tầm nhìn trong khung danh sách (tách từ CourseTree)

/** Between a row that was scrolled to and the edge, in pixels. */
const ROW_GAP = 8;

/**
 * Scrolls a list of `SplitView` just enough to show a row. `top` is what stays in place above the rows. Not
 * scrollIntoView, which may move the page too. On a phone the pane does not scroll, so this does nothing. False when the
 * row is not in a pane.
 */
export function scrollIntoPane(row: Element, top: Element): boolean {
  const pane = row.closest('section');
  if (!pane) return false;
  const rect = row.getBoundingClientRect();
  const above = top.getBoundingClientRect().bottom + ROW_GAP - rect.top;
  const below = rect.bottom + ROW_GAP - pane.getBoundingClientRect().bottom;
  if (above > 0) pane.scrollTop -= above;
  else if (below > 0) pane.scrollTop += below;
  return true;
}
