// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, tách từ QuizAttempt để phiên làm lại câu sai dùng chung

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { QuizPassageText } from '@/components/QuizPassageText';
import { questionRange } from '@/lib/quizPassages';
import type { PassageGroup } from '@/lib/quizPassages';
import type { Language, QuizPassage } from '@/types/api';

/**
 * The passage and one question about it: side by side or one above the other, each scrolling on its own. On a low screen
 * (`short`) they scroll as one.
 */
export function QuizPanes<T>({ group, language, questionId, children }: {
  /** The questions about the same passage as this one. */
  group: PassageGroup<T, QuizPassage>;
  language: Language | null;
  questionId: string;
  children: ReactNode;
}) {
  const { passage } = group;
  const panesRef = useRef<HTMLElement>(null);
  const range = questionRange(group.start, group.items.length);
  // Phones open a keyboard over the page, or shrink the page for it: keep what is being typed in sight.
  useEffect(() => {
    const viewport = window.visualViewport;
    const showInput = () => {
      const active = document.activeElement;
      if (active?.matches('input:not([type=radio])') && panesRef.current?.contains(active)) {
        active.scrollIntoView({ block: 'center' });
      }
    };
    viewport?.addEventListener('resize', showInput);
    return () => viewport?.removeEventListener('resize', showInput);
  }, []);

  return (
    <main
      ref={panesRef}
      key={passage?.id ?? 'no passage'}
      className="flex min-h-0 flex-1 flex-col lg:flex-row short:block short:overflow-y-auto"
    >
      {passage && (
        <div
          role="region"
          aria-label={`Đoạn văn cho ${range}`}
          // Scrolls on its own, so the keyboard must be able to reach it.
          tabIndex={0}
          className="h-[38%] shrink-0 space-y-3 overflow-y-auto border-b-2 border-line-strong bg-surface px-4 py-4 focus-visible:-outline-offset-2 sm:px-6 lg:h-auto lg:w-1/2 lg:border-b-0 lg:border-r lg:border-line lg:px-8 lg:py-6 short:h-auto short:overflow-visible"
        >
          <p className="text-sm font-semibold text-ink-soft">Đọc đoạn văn và trả lời {range}</p>
          <QuizPassageText passage={passage} language={language} />
        </div>
      )}
      <div
        key={questionId}
        className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 lg:px-8 lg:py-6 short:overflow-visible"
      >
        {children}
      </div>
    </main>
  );
}
