// LỊCH SỬ THAY ĐỔI
// 2026-12-29: ẩn được dòng tên bài khi danh sách đã gom theo bài
// 2026-12-28: đề bài hiện chữ gạch chân, in đậm
// 2026-12-24: màu theo vai trò
// 2026-12-23: tạo file

import { MarkedText } from '@/components/MarkedText';
import { languageTextProps } from '@/lib/utils';
import type { Language, WeakItem } from '@/types/api';

/** The word, or the prompt of a question that tests no particular word, and the lessons where it is still wrong. */
export function WeakItemText({
  item,
  language,
  hasLessons = true,
}: {
  item: WeakItem;
  language: Language | null;
  hasLessons?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="break-words">
        {item.isQuestion && (
          <span className="mr-2 rounded-md bg-raised px-1.5 py-0.5 text-xs text-ink-soft">
            Câu hỏi
          </span>
        )}
        <span
          {...languageTextProps(language)}
          className={item.isQuestion ? 'text-ink' : 'text-lg font-medium text-ink'}
        >
          {item.isQuestion ? <MarkedText text={item.text} /> : item.text}
        </span>
      </p>
      {hasLessons && (
        <p className="text-xs text-ink-muted break-words">{item.lessons.map((lesson) => lesson.title).join(' · ')}</p>
      )}
    </div>
  );
}
