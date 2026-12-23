// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

import { useState } from 'react';
import { Languages, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { speak, useVoice } from '@/lib/speech';
import { languageTextProps } from '@/lib/utils';
import type { Language, LessonWord } from '@/types/api';

/** The words of a lesson. Three columns, so it also fits a phone. */
export function LessonWordTable({ words, language }: { words: LessonWord[]; language: Language | null }) {
  const voice = useVoice(language?.ttsLocale);
  const [failed, setFailed] = useState(false);
  const textProps = languageTextProps(language);
  const canListen = voice !== null && !failed;

  return (
    <section aria-labelledby="words-heading" className="space-y-3 pt-6 border-t border-slate-200 dark:border-slate-800">
      <h2 id="words-heading" className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
        <Languages className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Từ vựng trong bài
      </h2>
      {language && !canListen && (
        <p role="status" className="text-sm text-amber-800 dark:text-amber-200">
          {failed
            ? 'Không phát được âm thanh trên thiết bị này.'
            : `Thiết bị này không có giọng đọc ${language.name} (${language.ttsLocale}).`}
        </p>
      )}
      <table className="w-full table-fixed text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr className="border-b border-slate-200 dark:border-slate-800">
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
          {words.map((word, index) => (
            <tr key={index} className="border-b border-slate-100 dark:border-slate-800 align-top">
              {canListen && (
                <td className="py-2">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-10 w-10 px-0"
                    aria-label={`Nghe ${word.text}`}
                    disabled={!voice}
                    onClick={() => voice && speak(word.text, voice, () => setFailed(true))}
                  >
                    <Volume2 className="w-4 h-4" />
                  </Button>
                </td>
              )}
              <td className="py-2 pr-3 break-words">
                <span {...textProps} className="block text-lg font-medium text-slate-900 dark:text-white">
                  {word.text}
                </span>
                {word.textAlt && (
                  <span {...textProps} className="block text-slate-600 dark:text-slate-300">
                    {word.textAlt}
                  </span>
                )}
                {word.reading && <span className="block text-indigo-700 dark:text-indigo-300">{word.reading}</span>}
              </td>
              <td className="py-2 break-words">
                <span className="block text-slate-900 dark:text-slate-100">{word.meaningVi}</span>
                {word.example && (
                  <span {...textProps} className="mt-1 block text-slate-600 dark:text-slate-400">
                    {word.example}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
