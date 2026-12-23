// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

import { languageTextProps } from '@/lib/utils';
import type { Language, WeakItem } from '@/types/api';

/** The word, or the prompt of a question that tests no particular word, and the lessons where it is still wrong. */
export function WeakItemText({ item, language }: { item: WeakItem; language: Language | null }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="break-words">
        {item.isQuestion && (
          <span className="mr-2 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs text-slate-600 dark:text-slate-300">
            Câu hỏi
          </span>
        )}
        <span
          {...languageTextProps(language)}
          className={item.isQuestion ? 'text-slate-900 dark:text-white' : 'text-lg font-medium text-slate-900 dark:text-white'}
        >
          {item.text}
        </span>
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
        {item.lessons.map((lesson) => lesson.title).join(' · ')}
      </p>
    </div>
  );
}
