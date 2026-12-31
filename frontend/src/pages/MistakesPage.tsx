// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, Sổ câu sai của người học

import { Link, useSearchParams } from 'react-router-dom';
import { CircleAlert, Clock } from 'lucide-react';
import { QuestionBody } from '@/components/AttemptQuestions';
import type { AttemptQuestion } from '@/components/AttemptQuestions';
import { EmptyCard } from '@/components/EmptyCard';
import { MarkedText } from '@/components/MarkedText';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuestionWindow, numbered, useOpenQuestion } from '@/components/QuestionWindow';
import { buttonClass } from '@/components/ui/primitives';
import { formatDue, useNow } from '@/lib/assignments';
import { FROM_QUIZ_LINK } from '@/lib/lessonQuiz';
import { timeText, useMistakes, waitsUntil } from '@/lib/mistakes';
import { namePictures } from '@/lib/pictures';
import { cn, languageTextProps } from '@/lib/utils';
import type { MistakeCourse, MistakeItem, Mistakes } from '@/types/api';

type ShownMistake = AttemptQuestion & { mistake: MistakeItem; waitAt: number | null };

function MistakeStatus({ question }: { question: ShownMistake }) {
  const { waitAt, mistake } = question;
  const Icon = waitAt === null ? CircleAlert : Clock;
  return (
    <span className={cn('flex items-center gap-1.5 text-sm font-medium', waitAt === null ? 'text-danger' : 'text-ink-soft')}>
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span className="min-w-0">
        {waitAt === null
          ? `Cần làm lại${mistake.rightCount > 0 ? ', đã đúng 1 lần' : ''}`
          : `Đúng 1 lần, làm lại sau ${timeText(waitAt)}`}
      </span>
    </span>
  );
}

/** The questions of a course by lesson and homework, the one with the latest mistake first. Has a window of its own. */
function CourseMistakes({ course, questions }: { course: MistakeCourse; questions: ShownMistake[] }) {
  const openQuestion = useOpenQuestion();
  const { language } = course;
  const sources = new Map<string, ShownMistake[]>();
  for (const question of questions) {
    const id = question.mistake.lessonId ?? question.mistake.assignmentId ?? '';
    sources.set(id, [...(sources.get(id) ?? []), question]);
  }
  const groups = [...sources.values()];
  return (
    <section ref={openQuestion.rootRef} aria-label={course.title} className="space-y-4">
      <h2 className="break-words text-lg font-bold text-ink">
        {course.title} <span className="text-sm font-normal text-ink-muted">{course.total} câu</span>
      </h2>
      {groups.map((group) => {
        const { questionId, sourceTitle, assignmentId } = group[0].mistake;
        return (
          <div key={questionId} className="space-y-2">
            <h3 className="break-words text-sm font-semibold text-ink-soft">
              {assignmentId && 'Bài tập về nhà: '}
              {sourceTitle}
            </h3>
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {group.map((question) => (
                <li key={question.id}>
                  <button
                    type="button"
                    data-question={question.id}
                    aria-haspopup="dialog"
                    onClick={() => openQuestion.open(question.id)}
                    className="flex min-h-14 w-full flex-col gap-1 px-4 py-3 text-left hover:bg-raised focus-visible:-outline-offset-2 md:flex-row md:items-center md:justify-between md:gap-6"
                  >
                    <span {...languageTextProps(language)} className="line-clamp-2 min-w-0 break-words text-ink">
                      <MarkedText text={namePictures(question.prompt)} isPlain />
                      {/* Generated listening questions all have the same prompt. */}
                      {question.wordText && ` ${question.wordText}`}
                    </span>
                    <span className="shrink-0">
                      <MistakeStatus question={question} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <QuestionWindow
        items={numbered(groups.flat())}
        openQuestion={openQuestion}
        language={language}
        renderVerdict={(question) => <MistakeStatus question={question} />}
        renderBody={(question, voice) => (
          <div className="space-y-4">
            <p className="break-words text-sm text-ink-muted">
              {question.mistake.sourceTitle} · Sai lúc {formatDue(question.mistake.wrongAt)}
            </p>
            <QuestionBody question={question} isOwn language={language} voice={voice} />
          </div>
        )}
      />
    </section>
  );
}

function EmptyBook({ rememberedCount }: { rememberedCount: number }) {
  return rememberedCount > 0 ? (
    <EmptyCard pose="happy">Sổ trống: bạn đã nhớ hết {rememberedCount} câu từng làm sai.</EmptyCard>
  ) : (
    <EmptyCard pose="sleepy">
      Bạn chưa sai câu nào. Câu làm sai trong quiz và bài tập về nhà sẽ tự vào đây để bạn làm lại.
    </EmptyCard>
  );
}

function Book({ book, loadedAt }: { book: Mistakes; loadedAt: number }) {
  const now = useNow();
  const [params, setParams] = useSearchParams();
  // The one in the address may have no mistakes any more.
  const course = book.courses.find(({ id }) => id === params.get('course'));

  const questions = book.items.map((mistake): ShownMistake => ({
    id: mistake.questionId,
    mistake,
    waitAt: waitsUntil(mistake, book, loadedAt, now),
    prompt: mistake.prompt,
    audioText: mistake.audioText,
    wordText: mistake.wordText,
    options: mistake.options,
    explanation: mistake.explanation,
    correctAnswers: mistake.correctAnswers,
    givenAnswer: mistake.givenAnswer,
    state: mistake.givenAnswer.trim() ? 'wrong' : 'skipped',
    passage: book.passages.find(({ id }) => id === mistake.passageId),
  }));
  const shown = course ? questions.filter(({ mistake }) => mistake.courseId === course.id) : questions;
  const waits = shown.flatMap(({ waitAt }) => waitAt ?? []);
  // The API has counted the whole book, but at the time it was asked.
  const cameDue = shown.filter(({ mistake, waitAt }) => waitAt === null && waitsUntil(mistake, book, loadedAt, loadedAt) !== null);
  const dueCount = (course ?? book).dueCount + cameDue.length;

  return (
    <>
      {book.courses.length > 1 && (
        <div role="group" aria-label="Lọc theo khóa" className="flex flex-wrap gap-2">
          {[null, ...book.courses].map((option) => (
            <button
              key={option?.id ?? 'all'}
              type="button"
              aria-pressed={option === (course ?? null)}
              onClick={() => setParams(option ? { course: option.id } : {}, { replace: true })}
              className={cn(
                'min-h-11 max-w-full break-words rounded-full border px-4 text-sm font-medium lg:min-h-9',
                option === (course ?? null) ? 'border-ink bg-ink text-page' : 'border-line-strong text-ink-soft hover:bg-raised'
              )}
            >
              {option ? option.title : 'Tất cả'} ({(option ?? book).total})
            </button>
          ))}
        </div>
      )}

      {dueCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
          <p className="text-xl font-bold text-ink">{dueCount} câu cần làm lại</p>
          <Link
            to={`/mistakes/practice${course ? `?course=${course.id}` : ''}`}
            state={FROM_QUIZ_LINK}
            className={buttonClass('primary', 'lg', 'w-full sm:w-auto')}
          >
            Làm lại
          </Link>
        </div>
      ) : (
        <EmptyCard pose="happy">
          Bạn đã làm hết các câu tới lượt.
          {waits.length > 0 && ` Câu tiếp theo lúc ${timeText(Math.min(...waits))}.`}
        </EmptyCard>
      )}

      {book.total > book.items.length && (
        <p className="text-sm text-ink-muted">
          Danh sách dưới đây là {book.items.length} câu sai gần nhất trong {book.total} câu. Khi làm lại, câu lâu nhất vẫn được hỏi trước.
        </p>
      )}
      {(course ? [course] : book.courses).map((each) => {
        const own = shown.filter(({ mistake }) => mistake.courseId === each.id);
        return own.length > 0 && <CourseMistakes key={each.id} course={each} questions={own} />;
      })}
    </>
  );
}

export function MistakesPage() {
  const query = useMistakes();
  const book = shownData(query);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-ink">Sổ câu sai</h1>
        <p className="text-sm text-ink-soft">Đúng 2 lần, cách nhau ít nhất 8 giờ, là câu rời sổ.</p>
      </div>
      <QueryStatus
        query={query}
        loading="Đang tải sổ câu sai..."
        fallback="Không tải được sổ câu sai."
        notFound="Máy chủ đang cập nhật, chưa xem được sổ câu sai. Vui lòng thử lại sau ít phút."
      />
      {book && (book.total === 0 ? <EmptyBook rememberedCount={book.rememberedCount} /> : <Book book={book} loadedAt={query.dataUpdatedAt} />)}
    </div>
  );
}
