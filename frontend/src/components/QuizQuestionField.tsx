// LỊCH SỬ THAY ĐỔI
// 2026-12-30: lựa chọn có hình: chạm vào hình là chọn, phóng to bằng nút riêng bên cạnh
// 2026-12-30: hiện lời nhắc câu số ngay khi người học muốn sang câu sau
// 2026-12-30: ô trả lời bằng số có hướng dẫn và lời nhắc; tên của lựa chọn có công thức
// 2026-12-29: key của lựa chọn là vị trí, vì bản xem trước có thể có hai lựa chọn còn trống
// 2026-12-28: tạo file, tách từ QuizSection; lựa chọn có nhãn A, B, C; rời câu thì dừng giọng đọc

import { useEffect, useId, useRef, useState } from 'react';
import type { Ref } from 'react';
import { Volume2 } from 'lucide-react';
import { MarkedText, formulaLabel, hasDrawings } from '@/components/MarkedText';
import { PictureZoom } from '@/components/Picture';
import { StatusText } from '@/components/StatusText';
import { Button, Input } from '@/components/ui/primitives';
import { readNumbers } from '@/lib/numberAnswer';
import { findPictures } from '@/lib/pictures';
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

/** It would be graded as wrong whatever the answer is. */
export const isUnreadableNumber = ({ type }: QuizQuestion, value: string) =>
  type === 'NumberAnswer' && value.trim() !== '' && !readNumbers(value);

/** Where an answer is typed. Give it the id of the question as `key`. */
function AnswerInput({ question, number, language, value, disabled, isHeldBack, onChange }: {
  question: QuizQuestion;
  number: number;
  language: Language | null;
  value: string;
  disabled: boolean;
  isHeldBack: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const isNumber = question.type === 'NumberAnswer';
  /** Not while the first number is still being typed. An answer from before was finished. */
  const [isChecked, setIsChecked] = useState(value !== '');
  const isUnreadable = (isChecked || isHeldBack) && isUnreadableNumber(question, value);
  const problemRef = useRef<HTMLDivElement>(null);
  // Right below the field, where a phone may have its keyboard.
  useEffect(() => {
    if (isHeldBack) problemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [isHeldBack]);
  return (
    <div className="space-y-2">
      <Input
        {...(!isNumber && languageTextProps(language))}
        aria-label={`Câu trả lời cho câu ${number}`}
        aria-describedby={isNumber ? `${isUnreadable ? `${id}-problem ` : ''}${id}-hint` : undefined}
        className="h-12 text-base"
        maxLength={MAX_ANSWER_LENGTH}
        // Not "decimal": that keyboard has no minus, slash or semicolon.
        inputMode="text"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setIsChecked(value !== '')}
      />
      {isNumber && (
        <>
          <p id={`${id}-hint`} className="text-sm text-ink-muted">
            Viết số, ví dụ 0,5 hoặc 1/2 hoặc -3. Không ghi đơn vị. Nhiều số thì cách nhau bằng dấu ;
          </p>
          <div ref={problemRef} role="status">
            {isUnreadable && (
              <StatusText id={`${id}-problem`} tone="warning">
                Chưa đọc được thành số, nộp như vậy sẽ bị tính là sai.
              </StatusText>
            )}
          </div>
        </>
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
  isHeldBack = false,
  onChange,
  fieldRef,
}: {
  question: QuizQuestion;
  number: number;
  language: Language | null;
  voice: SpeechSynthesisVoice | null | undefined;
  value: string;
  disabled: boolean;
  /** The learner wanted to go on with this answer, which is no number: says so even while it is being typed. */
  isHeldBack?: boolean;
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
            <div key={index} className="flex items-center gap-1">
              <label
                className={cn(
                  'flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-ink',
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
                  // Instead of the text of the label, which would read a formula twice.
                  aria-label={hasDrawings(option) ? `${optionLetter(index)}. ${formulaLabel(option)}` : undefined}
                  className="h-4 w-4 shrink-0"
                />
                <span className="shrink-0 font-semibold text-ink-soft">{optionLetter(index)}.</span>{' '}
                <span {...languageTextProps(language)} className="min-w-0 break-words">
                  <MarkedText text={option} isPlain />
                </span>
              </label>
              {/* Next to the label: a tap on the picture itself chooses the answer. */}
              {findPictures(option).map(({ path, alt }, i) => (
                <PictureZoom key={i} path={path} alt={alt} />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <AnswerInput
          key={question.id}
          question={question}
          number={number}
          language={language}
          value={value}
          disabled={disabled}
          isHeldBack={isHeldBack}
          onChange={onChange}
        />
      )}
    </fieldset>
  );
}
