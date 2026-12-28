// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, tách từ QuizSection

import { MarkedText } from '@/components/MarkedText';
import { languageTextProps } from '@/lib/utils';
import type { Language, QuizPassage } from '@/types/api';

export function QuizPassageText({ passage, language }: { passage: QuizPassage; language: Language | null }) {
  return (
    <div className="space-y-3">
      {passage.title && (
        <h3 {...languageTextProps(language)} className="font-bold text-ink break-words">
          <MarkedText text={passage.title} />
        </h3>
      )}
      <p {...languageTextProps(language)} className="leading-relaxed text-ink whitespace-pre-line break-words">
        <MarkedText text={passage.content} />
      </p>
      {passage.source && <p className="text-xs text-ink-muted break-words">Nguồn: {passage.source}</p>}
    </div>
  );
}
