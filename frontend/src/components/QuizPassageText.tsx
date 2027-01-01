// LỊCH SỬ THAY ĐỔI
// 2027-01-01: isPlain cho bản in: hình không có nút phóng to
// 2026-12-28: tạo file, tách từ QuizSection

import { MarkedText } from '@/components/MarkedText';
import { languageTextProps } from '@/lib/utils';
import type { Language, QuizPassage } from '@/types/api';

/** `isPlain`: as in MarkedText. */
export function QuizPassageText({ passage, language, isPlain }: {
  passage: QuizPassage;
  language: Language | null;
  isPlain?: boolean;
}) {
  return (
    <div className="space-y-3">
      {passage.title && (
        <h3 {...languageTextProps(language)} className="font-bold text-ink break-words">
          <MarkedText text={passage.title} isPlain={isPlain} />
        </h3>
      )}
      <p {...languageTextProps(language)} className="leading-relaxed text-ink whitespace-pre-line break-words">
        <MarkedText text={passage.content} isPlain={isPlain} />
      </p>
      {passage.source && <p className="text-xs text-ink-muted break-words">Nguồn: {passage.source}</p>}
    </div>
  );
}
