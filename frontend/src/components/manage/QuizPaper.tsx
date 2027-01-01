// LỊCH SỬ THAY ĐỔI
// 2027-01-01: bảng đáp án kèm giải thích không rộng hơn giấy; cỡ chữ to thì bảng đáp án 8 cột; tên đề trống thì bỏ dấu hai chấm
// 2027-01-01: tạo file, tờ đề và tờ đáp án để in

import type { ReactNode } from 'react';
import { MarkedText } from '@/components/MarkedText';
import { QuizPassageText } from '@/components/QuizPassageText';
import { optionLetter } from '@/components/QuizQuestionField';
import { hasPictures } from '@/lib/pictures';
import { listeningNumbers, paperGroups } from '@/lib/quizPaper';
import type { AnswerPart } from '@/lib/quizPaper';
import { questionRange } from '@/lib/quizPassages';
import { languageTextProps } from '@/lib/utils';
import type { Language, ManageQuiz, ManageQuizQuestion } from '@/types/api';

/** A line to write on. */
const Blank = ({ label, className }: { label: string; className: string }) => (
  <span className={`flex items-end gap-1 ${className}`}>
    {label} <span className="flex-1 border-b border-dotted border-black" />
  </span>
);

/** Never with the answers or `wordText`, which can give them away: what is only hidden can still be copied out of a PDF. */
function PaperQuestion({ question, number, language }: { question: ManageQuizQuestion; number: number; language: Language | null }) {
  const textProps = languageTextProps(language);
  // Everything stands on the line of a fraction, but next to the top of a picture.
  const line = question.options.some(hasPictures) ? 'items-start' : 'items-baseline';
  return (
    <li className="break-inside-avoid pt-[0.8em]">
      <p {...textProps} className="whitespace-pre-line break-words">
        <strong>Câu {number}.</strong> {question.audioText && <em>(câu nghe) </em>}
        <MarkedText text={question.prompt} isPlain />
      </p>
      {question.type === 'SingleChoice' ? (
        <ol data-options className={`mt-[0.3em] grid gap-x-4 gap-y-[0.3em] ${line}`}>
          {question.options.map((option, index) => (
            <li key={index} className={`flex min-w-0 gap-1 ${line}`}>
              <strong>{optionLetter(index)}.</strong>{' '}
              <span {...textProps} className="min-w-0 break-words">
                <MarkedText text={option} isPlain />
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="pt-[1em]">
          <Blank label="Trả lời:" className={question.type === 'NumberAnswer' ? 'w-1/2' : ''} />
        </div>
      )}
    </li>
  );
}

function Answer({ question, language }: { question: ManageQuizQuestion; language: Language | null }) {
  if (question.type === 'SingleChoice') return optionLetter(question.options.indexOf(question.answers[0]));
  return <span {...languageTextProps(language)}>{question.answers.join(' / ')}</span>;
}

function AnswerSheet({ quiz, title, language, isLarge, hasExplanations }: {
  quiz: ManageQuiz;
  title: string;
  language: Language | null;
  isLarge: boolean;
  hasExplanations: boolean;
}) {
  const numbered = quiz.questions.map((question, index) => ({ question, number: index + 1 }));
  const choices = numbered.filter(({ question }) => question.type === 'SingleChoice');
  const written = numbered.filter(({ question }) => question.type !== 'SingleChoice');
  const listening = listeningNumbers(quiz);
  return (
    <section aria-label="Đáp án" className="sheet break-before-page">
      <h2 className="break-words text-center text-[1.25em] font-bold">Đáp án{title && `: ${title}`}</h2>
      {listening.length > 0 && (
        <div className="pt-[1em]">
          <h3 className="break-after-avoid font-bold">Chữ cần đọc cho câu nghe</h3>
          {listening.map((number) => (
            <p key={number} className="break-inside-avoid break-words">
              <strong>Câu {number}:</strong> <span {...languageTextProps(language)}>{quiz.questions[number - 1].audioText}</span>
            </p>
          ))}
        </div>
      )}
      {hasExplanations ? (
        <table className="mt-[1em] w-full table-fixed border-collapse text-left [&_td]:border [&_td]:border-black [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_th]:border [&_th]:border-black [&_th]:px-2 [&_th]:py-1">
          <thead>
            <tr>
              <th className="w-[3.5em]">Câu</th>
              <th className="w-[30%]">Đáp án</th>
              <th>Giải thích</th>
            </tr>
          </thead>
          <tbody>
            {numbered.map(({ question, number }) => (
              <tr key={question.id} className="break-inside-avoid">
                <td>{number}</td>
                <td className="break-words font-bold">
                  <Answer question={question} language={language} />
                </td>
                <td className="whitespace-pre-line break-words">
                  <MarkedText text={question.explanation ?? ''} isPlain />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          {choices.length > 0 && (
            // "100. D" has to fit into one line.
            <ul className={`mt-[1em] grid ${isLarge ? 'grid-cols-8' : 'grid-cols-10'} border-l border-t border-black text-center`}>
              {choices.map(({ question, number }) => (
                <li key={question.id} className="break-inside-avoid border-b border-r border-black py-1">
                  {number}. <strong><Answer question={question} language={language} /></strong>
                </li>
              ))}
            </ul>
          )}
          {written.length > 0 && (
            <ul className="mt-[1em] space-y-1">
              {written.map(({ question, number }) => (
                <li key={question.id} className="break-inside-avoid break-words">
                  <strong>Câu {number}:</strong> <Answer question={question} language={language} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** The exam as it is printed: black on white, whatever the theme of the page is. */
export function QuizPaper({ quiz, title, minutes, hasNameLine, isLarge, answerPart, language }: {
  quiz: ManageQuiz;
  title: string;
  /** Null for no line about the time. */
  minutes: number | null;
  hasNameLine: boolean;
  isLarge: boolean;
  answerPart: AnswerPart;
  language: Language | null;
}): ReactNode {
  return (
    <div className={`paper ${isLarge ? 'text-[14pt]' : 'text-[12pt]'} leading-normal`}>
      <section aria-label="Đề" className="sheet">
        {title && <h2 className="break-words text-center text-[1.35em] font-bold leading-tight">{title}</h2>}
        {minutes !== null && <p className="pt-1 text-center">Thời gian làm bài: {minutes} phút</p>}
        {hasNameLine && (
          <div className="flex gap-3 pt-[1em]">
            <Blank label="Họ tên:" className="flex-[5]" />
            <Blank label="Lớp:" className="flex-[2]" />
            <Blank label="Điểm:" className="flex-[2]" />
          </div>
        )}
        {paperGroups(quiz).map(({ passage, start, items }) => (
          <div key={start}>
            {passage && (
              <div className="break-after-avoid pt-[1.2em]">
                <p className="break-after-avoid font-bold italic">
                  Đọc đoạn văn và trả lời {questionRange(start, items.length)}.
                </p>
                <div className="paper-passage mt-[0.4em]">
                  <QuizPassageText passage={passage} language={language} isPlain />
                </div>
              </div>
            )}
            <ol>
              {items.map((question, index) => (
                <PaperQuestion key={question.id} question={question} number={start + index + 1} language={language} />
              ))}
            </ol>
          </div>
        ))}
      </section>
      {answerPart !== 'none' && (
        <AnswerSheet quiz={quiz} title={title} language={language} isLarge={isLarge} hasExplanations={answerPart === 'explained'} />
      )}
    </div>
  );
}
