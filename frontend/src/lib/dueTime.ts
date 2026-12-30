// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, hạn nộp trong form của người dạy: đổi giữa ô nhập và UTC, nút chọn nhanh, kiểm tra

/** Like the API. */
const MAX_DAYS_AHEAD = 366;
const DUE_HOUR = 21;

const two = (value: number) => String(value).padStart(2, '0');

/** For `<input type="datetime-local">`: the time of this device, without seconds. */
export const toDueInput = (date: Date) =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;

/** 21:00 that many days from now. By the calendar: a day may have 23 hours. */
function evening(days: number): string {
  const date = new Date();
  date.setHours(DUE_HOUR, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return toDueInput(date);
}

export const quickDues = () => [
  { label: 'Tối mai', value: evening(1) },
  { label: '3 ngày nữa', value: evening(3) },
  // On a Sunday, the next one.
  { label: 'Chủ nhật', value: evening(7 - new Date().getDay()) },
  { label: '1 tuần nữa', value: evening(7) },
];

const latestDue = () => {
  const date = new Date();
  date.setDate(date.getDate() + MAX_DAYS_AHEAD);
  return date;
};

export const dueLimits = () => ({ min: toDueInput(new Date()), max: toDueInput(latestDue()) });

/** What the API would say, before asking it. `stored`: the due time of now, which may be kept after it has passed. */
export function findDueProblem(value: string, stored?: string): string | null {
  if (stored && value === toDueInput(new Date(stored))) return null;
  const due = new Date(value).getTime();
  if (Number.isNaN(due)) return 'Hãy chọn ngày và giờ nộp.';
  if (due <= Date.now()) return 'Hạn nộp phải sau thời điểm hiện tại.';
  if (due > latestDue().getTime()) return `Hạn nộp không được cách hôm nay quá ${MAX_DAYS_AHEAD} ngày.`;
  return null;
}

/** To UTC. Untouched, exactly what the API sent: the field does not show the seconds. */
export const toDueAt = (value: string, stored?: string) =>
  stored && value === toDueInput(new Date(stored)) ? stored : new Date(value).toISOString();
