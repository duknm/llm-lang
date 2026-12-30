// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nút chọn nhanh đang chọn có nền nhạt
// 2026-12-29: tạo file, ô hạn nộp kèm nút chọn nhanh, dùng cho form giao bài và hộp gia hạn

import { useId } from 'react';
import { StatusText } from '@/components/StatusText';
import { Button, Input } from '@/components/ui/primitives';
import { dueLimits, findDueProblem, quickDues } from '@/lib/dueTime';

export function DueField({ label, value, stored, onChange }: {
  label: string;
  value: string;
  /** The due time of now: it may stay, also when it has passed. */
  stored?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const problem = findDueProblem(value, stored);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <Input
        id={id}
        type="datetime-local"
        className="h-11 max-w-xs md:h-9"
        {...dueLimits()}
        value={value}
        aria-invalid={problem !== null || undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {problem && (
        <div id={`${id}-problem`} role="alert">
          <StatusText tone="danger">{problem}</StatusText>
        </div>
      )}
      <div role="group" aria-label="Chọn nhanh hạn nộp, lúc 21:00" className="flex flex-wrap gap-2">
        {quickDues().map((quick) => (
          <Button
            key={quick.label}
            variant="outline"
            type="button"
            aria-pressed={quick.value === value}
            className="h-11 px-3 aria-pressed:border-accent-text aria-pressed:bg-accent-soft aria-pressed:text-accent-text md:h-9"
            onClick={() => onChange(quick.value)}
          >
            {quick.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
