// LỊCH SỬ THAY ĐỔI
// 2026-12-28: đề bài, câu trả lời và đáp án hiện chữ gạch chân, in đậm
// 2026-12-24: màu theo vai trò, cảnh báo có icon, viền focus chung
// 2026-12-24: 403 và 404 thì không giữ dữ liệu cũ
// 2026-12-23: danh sách câu nhận focus để cuộn được bằng bàn phím
// 2026-12-23: tạo file

import { Fragment } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { apiClient } from '@/api/client';
import { MarkedText } from '@/components/MarkedText';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { cn, formatDateTime, languageTextProps } from '@/lib/utils';
import type { Language, LearnerAnswer } from '@/types/api';

/** Only the prompt was copied when the learner submitted, so the answers shown are always those of today. */
function CorrectAnswers({ answer, language }: { answer: LearnerAnswer; language: Language | null }) {
  if (answer.questionState === 'Deleted') {
    return <p className="text-ink-muted">Câu này đã bị xóa sau lần làm, nên không còn đáp án.</p>;
  }
  if (answer.questionState === 'PromptChanged') {
    return (
      <p className="text-ink-muted">Đề của câu này đã được sửa sau lần làm, nên không hiện đáp án.</p>
    );
  }
  const isEdited = answer.questionState === 'Edited';
  return (
    <>
      <p className="break-words text-ink-soft">
        {isEdited ? 'Đáp án hiện tại' : 'Đáp án đúng'}:{' '}
        <strong {...languageTextProps(language)}>
          {answer.currentAnswers.map((text, index) => (
            <Fragment key={index}>
              {index > 0 && ' / '}
              <MarkedText text={text} />
            </Fragment>
          ))}
        </strong>
      </p>
      {isEdited && (
        <StatusText tone="warning">Câu này đã thay đổi sau lần làm, đáp án lúc đó có thể khác.</StatusText>
      )}
    </>
  );
}

function AnswerItem({ answer, language }: { answer: LearnerAnswer; language: Language | null }) {
  const Icon = answer.isCorrect ? CheckCircle2 : XCircle;
  return (
    <li className="space-y-1.5 rounded-xl border border-line p-4 text-sm">
      <p
        className={cn(
          'flex items-center gap-1.5 font-semibold',
          answer.isCorrect ? 'text-success' : 'text-danger'
        )}
      >
        <Icon className="w-4 h-4 shrink-0" /> {answer.isCorrect ? 'Đúng' : 'Sai'}
      </p>
      <p {...languageTextProps(language)} className="font-medium text-ink whitespace-pre-line break-words">
        <MarkedText text={answer.prompt} />
      </p>
      {/* Generated listening questions all have the same prompt: only the word tells them apart. */}
      {answer.wordText && (
        <p className="break-words text-ink-soft">
          Từ được hỏi:{' '}
          <strong {...languageTextProps(language)} className="text-base text-accent-text">
            {answer.wordText}
          </strong>
        </p>
      )}
      <p className="break-words text-ink-soft">
        Đã trả lời:{' '}
        {answer.givenAnswer.trim() ? (
          <strong {...languageTextProps(language)}>
            <MarkedText text={answer.givenAnswer} />
          </strong>
        ) : (
          <em>(bỏ trống)</em>
        )}
      </p>
      <CorrectAnswers answer={answer} language={language} />
    </li>
  );
}

/** Every answer of one attempt. */
export function AttemptDetail({ courseId, userId, attemptId }: { courseId: string; userId: string; attemptId: string }) {
  const query = useQuery({
    queryKey: ['manage-learner-attempt', courseId, userId, attemptId],
    queryFn: () => apiClient.getLearnerAttempt(courseId, userId, attemptId),
  });
  const data = shownData(query);

  return (
    <div className="space-y-4">
      <QueryStatus
        query={query}
        loading="Đang tải lần làm..."
        fallback="Không tải được lần làm này."
        notFound="Không tìm thấy lần làm quiz này."
      />
      {data && (
        <>
          <div className="space-y-1 text-sm text-ink-soft">
            <p className="font-semibold text-ink break-words">{data.attempt.lessonTitle}</p>
            <p>
              {formatDateTime(data.attempt.submittedAt)} · Đúng {data.attempt.correctCount}/
              {data.attempt.totalCount} câu ({data.attempt.scorePercent}%) ·{' '}
              {data.attempt.passed ? 'Đạt' : 'Chưa đạt'}
            </p>
          </div>
          {/* Focusable so that the arrow keys and Page Down scroll the dialog: nothing else in here takes the focus. */}
          <div
            role="region"
            aria-label="Các câu trả lời"
            tabIndex={0}
            className="scroll-region"
          >
            <ul className="space-y-3">
              {data.answers.map((answer, index) => (
                <AnswerItem key={index} answer={answer} language={data.language} />
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
