// LỊCH SỬ THAY ĐỔI
// 2026-12-29: key của lựa chọn là vị trí, vì bản xem trước có thể có hai lựa chọn còn trống
// 2026-12-28: tạo file, tách từ QuizSection; lựa chọn có nhãn A, B, C; rời câu thì dừng giọng đọc

import { useEffect, useState } from 'react';
import type { Ref } from 'react';
import { Volume2 } from 'lucide-react';
import { MarkedText } from '@/components/MarkedText';
import { StatusText } from '@/components/StatusText';
import { Button, Input } from '@/components/ui/primitives';
import { speak, stopSpeaking } from '@/lib/speech';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language, QuizQuestion } from '@/types/api';

const MAX_ANSWER_LENGTH = 300;

/** A, B, C... */
export const optionLetter = (index: number) => String.fromCharCode(65 + index);

// Stable reference: an inline callback would run again on every render and steal the focus.
const focusElement = (element: HTMLElement | null) => element?.focus();

export function AudioPrompt({
  text,
  language,
  voice,
}: {
  text: string;
  language: Language | null;
  voice: SpeechSynthesisVoice | null | undefined;
}) {
  const [failed, setFailed] = useState(false);
  const [textShown, setTextShown] = useState(false);

  // The next question must not be answered over the voice of this one.
  useEffect(() => stopSpeaking, []);

  if (voice !== null && !failed) {
    return (
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={!voice}
        onClick={() => voice && speak(text, voice, () => setFailed(true))}
      >
        <Volume2 className="w-4 h-4" /> {voice ? 'Nghe' : 'Đang tìm giọng đọc...'}
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      <StatusText tone="warning">
        {failed
          ? 'Không phát được âm thanh trên thiết bị này.'
          : `Thiết bị này không có giọng đọc${language ? ` ${language.name} (${language.ttsLocale})` : ' phù hợp'}.`}{' '}
        Bạn có thể xem chữ để làm câu này.
      </StatusText>
      {textShown ? (
        <p {...languageTextProps(language)} ref={focusElement} tabIndex={-1} className="text-lg text-ink break-words">
          {text}
        </p>
      ) : (
        <Button type="button" variant="outline" size="lg" onClick={() => setTextShown(true)}>
          Hiện chữ
        </Button>
      )}
    </div>
  );
}

/** One question to answer. */
export function QuizQuestionField({
  question,
  number,
  language,
  voice,
  value,
  disabled,
  onChange,
  fieldRef,
}: {
  question: QuizQuestion;
  number: number;
  language: Language | null;
  voice: SpeechSynthesisVoice | null | undefined;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  /** Focused when the question comes up. */
  fieldRef?: Ref<HTMLFieldSetElement>;
}) {
  // No answer is not a choice: in the preview of the editor several options may still be empty.
  const isChosen = (option: string) => value !== '' && value === option;
  return (
    // The ring goes around the number: around everything it would run into the text.
    <fieldset ref={fieldRef} tabIndex={-1} className="group min-w-0 space-y-4 focus-visible:outline-none">
      <legend className="mb-3 rounded-lg bg-ink px-3 py-1 text-sm font-bold text-page outline-2 outline-offset-2 outline-accent-text group-focus-visible:outline">
        Câu {number}
      </legend>
      <p {...languageTextProps(language)} className="text-lg font-medium text-ink whitespace-pre-line break-words">
        <MarkedText text={question.prompt} />
      </p>
      {question.audioText && <AudioPrompt text={question.audioText} language={language} voice={voice} />}

      {question.type === 'SingleChoice' ? (
        <div className="space-y-2.5">
          {question.options.map((option, index) => (
            <label
              key={index}
              className={cn(
                'flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-ink',
                isChosen(option) ? 'border-accent-text bg-accent-soft' : 'border-line-strong',
                disabled ? 'cursor-default' : 'cursor-pointer'
              )}
            >
              <input
                type="radio"
                name={question.id}
                value={option}
                checked={isChosen(option)}
                disabled={disabled}
                onChange={() => onChange(option)}
                className="h-4 w-4 shrink-0"
              />
              <span className="shrink-0 font-semibold text-ink-soft">{optionLetter(index)}.</span>{' '}
              <span {...languageTextProps(language)} className="min-w-0 break-words">
                <MarkedText text={option} />
              </span>
            </label>
          ))}
        </div>
      ) : (
        <Input
          {...languageTextProps(language)}
          aria-label={`Câu trả lời cho câu ${number}`}
          className="h-12 text-base"
          maxLength={MAX_ANSWER_LENGTH}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </fieldset>
  );
}
