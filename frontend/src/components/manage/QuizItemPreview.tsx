// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, xem trước mục đang soạn của quiz đúng như người học thấy

import { useState } from 'react';
import { MarkedText } from '@/components/MarkedText';
import { QuizPassageText } from '@/components/QuizPassageText';
import { QuizQuestionField } from '@/components/QuizQuestionField';
import { questionRange } from '@/lib/quizPassages';
import type { PassageDraft, QuestionDraft, QuizForm, QuizItem } from '@/lib/quizForm';
import { useVoice } from '@/lib/speech';
import type { Language } from '@/types/api';

function Passage({ passage, language }: { passage: PassageDraft; language: Language | undefined }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      {passage.content.trim() ? (
        <QuizPassageText
          passage={{ id: String(passage.key), title: passage.title || null, content: passage.content, source: passage.source || null }}
          language={language ?? null}
        />
      ) : (
        <p className="text-sm text-ink-muted">Bài đọc chưa có nội dung.</p>
      )}
    </div>
  );
}

/** An answer can be tried out. It goes nowhere. */
function Question({ draft, number, language }: { draft: QuestionDraft; number: number; language: Language | undefined }) {
  const [answer, setAnswer] = useState('');
  const voice = useVoice(language?.ttsLocale);
  return (
    <div className="space-y-4">
      <QuizQuestionField
        question={{
          id: `preview-${draft.key}`,
          type: draft.type,
          prompt: draft.prompt,
          audioText: draft.audioText.trim() || null,
          options: draft.type === 'SingleChoice' ? draft.options : [],
        }}
        number={number}
        language={language ?? null}
        voice={voice}
        value={answer}
        disabled={false}
        onChange={setAnswer}
      />
      {draft.explanation.trim() && (
        <div className="space-y-1 border-t border-line pt-3 text-sm text-ink-soft">
          <p className="text-xs font-semibold text-ink-muted">Hiện sau khi nộp bài</p>
          <p className="whitespace-pre-line break-words">
            <strong>Giải thích:</strong> <MarkedText text={draft.explanation} />
          </p>
        </div>
      )}
    </div>
  );
}

/** What learners see of the open item, while it is being typed. */
export function QuizItemPreview({ form, item, language }: { form: QuizForm; item: QuizItem; language: Language | undefined }) {
  const index = form.questions.findIndex((d) => d.key === item);
  const question = form.questions[index];
  const passage = form.passages.find((p) => p.key === (question ? question.passageKey : item));
  const first = form.questions.findIndex((d) => d.passageKey === passage?.key);
  const count = form.questions.filter((d) => d.passageKey === passage?.key).length;

  return (
    <div className="space-y-4 px-4 py-4 sm:px-6 md:py-5">
      <h2 className="text-xs font-semibold text-ink-muted">Người học sẽ thấy</h2>
      {item === 'settings' && (
        <p className="text-sm text-ink">
          Quiz {form.questions.length} câu, đạt từ {form.passPercent || '…'}%
          {form.timeLimit ? `, làm trong ${form.timeLimit} phút` : ', không giới hạn thời gian'}.
        </p>
      )}
      {passage && (
        <div className="space-y-2">
          {count > 0 && <p className="text-xs text-ink-muted">Bài đọc cho {questionRange(first, count)}</p>}
          <Passage passage={passage} language={language} />
        </div>
      )}
      {question && <Question key={question.key} draft={question} number={index + 1} language={language} />}
    </div>
  );
}
