// LỊCH SỬ THAY ĐỔI
// 2026-12-28: nút trên điện thoại cao ít nhất 44px
// 2026-12-26: hiện dạng chữ người học chọn; dạng thứ hai có lang và font riêng
// 2026-12-24: màu theo vai trò, cảnh báo có icon
// 2026-12-23: tạo file

import { useState } from 'react';
import { Languages, Volume2 } from 'lucide-react';
import { StatusText } from '@/components/StatusText';
import { Button } from '@/components/ui/primitives';
import { speak, useVoice } from '@/lib/speech';
import { cn, languageTextProps } from '@/lib/utils';
import { shownForms, textAltLanguage } from '@/lib/wordForms';
import type { Language, LessonWord, WordForm } from '@/types/api';

/** The words of a lesson. Three columns, so it also fits a phone. */
export function LessonWordTable({
  words,
  language,
  wordForm,
}: {
  words: LessonWord[];
  language: Language | null;
  /** The learner's choice for this language; both forms without one. */
  wordForm?: WordForm;
}) {
  const voice = useVoice(language?.ttsLocale);
  const [failed, setFailed] = useState(false);
  const textProps = languageTextProps(language);
  const altProps = languageTextProps(language && textAltLanguage(language));
  const canListen = voice !== null && !failed;

  return (
    <section aria-labelledby="words-heading" className="space-y-3 pt-6 border-t border-line">
      <h2 id="words-heading" className="flex items-center gap-2 text-xl font-bold text-ink">
        <Languages className="w-5 h-5 text-accent-text" /> Từ vựng trong bài
      </h2>
      {language && !canListen && (
        <StatusText tone="warning" role="status">
          {failed
            ? 'Không phát được âm thanh trên thiết bị này.'
            : `Thiết bị này không có giọng đọc ${language.name} (${language.ttsLocale}).`}
        </StatusText>
      )}
      <table className="w-full table-fixed text-left text-sm">
        <thead className="text-xs text-ink-muted">
          <tr className="border-b border-line">
            {canListen && (
              <th scope="col" className="w-12 py-2">
                <span className="sr-only">Nghe</span>
              </th>
            )}
            <th scope="col" className="w-2/5 py-2 pr-3 font-semibold">
              Từ
            </th>
            <th scope="col" className="py-2 font-semibold">
              Nghĩa
            </th>
          </tr>
        </thead>
        <tbody>
          {words.map((word, index) => {
            const forms = shownForms(word, wordForm);
            return (
              <tr key={index} className="border-b border-line align-top">
                {canListen && (
                  <td className="py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 w-11 px-0"
                      aria-label={`Nghe ${forms[0].text}`}
                      disabled={!voice}
                      // Always this form, whichever one is shown: it is the one the voice is for.
                      onClick={() => voice && speak(word.text, voice, () => setFailed(true))}
                    >
                      <Volume2 className="w-4 h-4" />
                    </Button>
                  </td>
                )}
                <td className="py-2 pr-3 break-words">
                  {forms.map(({ text, isAlt }, position) => (
                    <span
                      key={position}
                      {...(isAlt ? altProps : textProps)}
                      className={cn('block', position === 0 ? 'text-lg font-medium text-ink' : 'text-ink-soft')}
                    >
                      {text}
                    </span>
                  ))}
                  {word.reading && <span className="block text-accent-text">{word.reading}</span>}
                </td>
                <td className="py-2 break-words">
                  <span className="block text-ink">{word.meaningVi}</span>
                  {word.example && (
                    <span {...textProps} className="mt-1 block text-ink-soft">
                      {word.example}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
