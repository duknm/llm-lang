// LỊCH SỬ THAY ĐỔI
// 2027-01-01: nút "In đề" ở tab Quiz
// 2026-12-30: ẩn tab Từ vựng khi khóa không gắn ngôn ngữ và bài không có từ
// 2026-12-29: tên dài không đẩy nút "Thao tác khác" ra ngoài màn hình điện thoại
// 2026-12-29: sửa quiz ở trang riêng thay cho cửa sổ; xong thì vị trí bàn phím về lại nút đã mở
// 2026-12-29: lời báo đã xóa bài đi theo khi chuyển trang
// 2026-12-29: tạo file, một bài học ở tab Nội dung: bài giảng, từ vựng, quiz (tách từ ManagePage)

import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { MoreHorizontal, Pencil, Printer, Trash2 } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { LessonVideo } from '@/components/LessonVideo';
import { LessonWordsEditor } from '@/components/LessonWordsEditor';
import { LessonWordTable } from '@/components/LessonWordTable';
import { MORE_BUTTON } from '@/components/manage/ChapterPanel';
import { LessonEditor } from '@/components/manage/LessonEditor';
import { QuizPreview } from '@/components/manage/QuizPreview';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { PopupMenu, popupItemClass } from '@/components/PopupMenu';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Button, buttonClass } from '@/components/ui/primitives';
import { printLink } from '@/lib/exercises';
import { cn } from '@/lib/utils';
import { CARDS_LOST, FROM_QUIZ, KEEP_FEEDBACK } from '@/pages/manage/ManageArea';
import type { CourseContext } from '@/pages/manage/ManageCourseLayout';
import type { ChapterWithLessons, LessonDetail, LessonSummary } from '@/types/api';

const TABS = [
  { tab: 'lecture', label: 'Bài giảng' },
  { tab: 'words', label: 'Từ vựng' },
  { tab: 'quiz', label: 'Quiz' },
] as const;
export type LessonTab = (typeof TABS)[number]['tab'];

/** Of the address. Anything unknown is the lecture. */
export const toLessonTab = (text: string | null): LessonTab => TABS.find(({ tab }) => tab === text)?.tab ?? 'lecture';

const tabLink = (lessonId: string, tab: LessonTab) => `?lesson=${lessonId}${tab === 'lecture' ? '' : `&tab=${tab}`}`;

/** On a phone the tab next to it says of what. */
const editLabel = (what: string) => (
  <span>
    Sửa{' '}<span className="sr-only sm:not-sr-only">{what}</span>
  </span>
);

/** Give it the lesson id as key. */
export function LessonPanel({
  lesson,
  chapter,
  tab,
  context,
}: {
  lesson: LessonSummary;
  chapter: ChapterWithLessons;
  tab: LessonTab;
  context: CourseContext;
}) {
  const { course, courseQuery, languages, isUnconfirmed, refreshAll, showFeedback, showSuccess, showWriteError } = context;
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['lesson', lesson.id], queryFn: () => apiClient.getLesson(lesson.id) });
  const detail = shownData(query);
  const language = languages.find((l) => l.code === course.languageCode);
  // A course without a language has no use for words, but none that are there may be out of reach. Until the lesson is
  // loaded nobody knows, so an address with this tab waits.
  const hasWordsTab = course.languageCode !== null || (detail ? detail.words.length > 0 : tab === 'words');

  const [editing, setEditing] = useState<{ lesson: LessonDetail; isTitleFirst: boolean } | null>(null);
  const [isOpening, setIsOpening] = useState(false);
  const [isEditingWords, setIsEditingWords] = useState(false);
  /** The editor was asked for, and nobody has gone to another tab since. */
  const isEditWanted = useRef(false);
  const mainButtonRef = useRef<HTMLButtonElement>(null);
  const quizLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (tab === 'lecture') return;
    isEditWanted.current = false;
    setIsOpening(false);
    setEditing(null);
  }, [tab]);

  // The editor had the focus, and is gone.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing && document.activeElement === document.body) mainButtonRef.current?.focus();
    wasEditing.current = editing !== null;
  }, [editing]);

  // Back from the quiz editor. Not by Back or Forward or a reload, which find the same state again.
  const { isFromQuiz } = (useLocation().state ?? {}) as Partial<typeof FROM_QUIZ>;
  const navigationType = useNavigationType();
  const isReturning = isFromQuiz && navigationType !== 'POP';
  const isLoaded = detail !== undefined;
  useEffect(() => {
    if (isReturning && isLoaded && document.activeElement === document.body) quizLinkRef.current?.focus();
  }, [isReturning, isLoaded]);

  // Starts from what the server has now: a lesson has no version, so an older text would undo what others changed.
  const openEditor = async (isTitleFirst: boolean) => {
    isEditWanted.current = true;
    setIsOpening(true);
    const { data, error } = await query.refetch();
    if (!isEditWanted.current) return;
    isEditWanted.current = false;
    setIsOpening(false);
    if (data && !error) setEditing({ lesson: data, isTitleFirst });
    else showFeedback({ text: getUserErrorMessage(error, 'Không thể tải nội dung bài học.'), isError: true });
  };

  const remove = useMutation({
    mutationFn: () => apiClient.deleteLesson(lesson.id),
    onSuccess: () => {
      showSuccess('Đã xóa bài học.');
      void refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể xóa bài học.'),
  });

  if (tab === 'words' && !hasWordsTab) return <Navigate to={tabLink(lesson.id, 'lecture')} replace />;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-xs text-ink-muted">{chapter.title}</p>
          <h2 className="break-words text-xl font-bold text-ink">{lesson.title}</h2>
        </div>
        {!editing && (
          <PopupMenu
            label="Thao tác khác với bài"
            trigger={<MoreHorizontal aria-hidden="true" className="h-5 w-5" />}
            triggerClassName={MORE_BUTTON}
          >
            <button
              type="button"
              disabled={!detail || isOpening}
              onClick={() => {
                if (tab !== 'lecture') navigate(tabLink(lesson.id, 'lecture'), { replace: true });
                void openEditor(true);
              }}
              className={popupItemClass()}
            >
              <Pencil aria-hidden="true" className="h-4 w-4" /> Sửa thông tin bài
            </button>
            <button
              type="button"
              disabled={remove.isPending || isUnconfirmed(courseQuery)}
              onClick={() => {
                if (!window.confirm(`Xóa bài học "${lesson.title}"?${CARDS_LOST}`)) return;
                remove.mutate(undefined, {
                  onSuccess: () => navigate({ search: `?chapter=${chapter.id}` }, { replace: true, state: KEEP_FEEDBACK }),
                });
              }}
              className={popupItemClass('text-danger hover:text-danger')}
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" /> Xóa bài học
            </button>
          </PopupMenu>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line">
        <nav aria-label="Các phần của bài" className="-mb-px flex">
          {TABS.filter(({ tab: name }) => name !== 'words' || hasWordsTab).map(({ tab: name, label }) => (
            <Link
              key={name}
              to={tabLink(lesson.id, name)}
              // One step back in the history leads to the lesson before, not through its tabs.
              replace
              preventScrollReset
              aria-current={name === tab ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center border-b-[3px] px-3 text-sm font-medium focus-visible:-outline-offset-2',
                name === tab ? 'border-accent-text font-semibold text-accent-text' : 'border-transparent text-ink-soft hover:text-ink'
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        {detail && tab === 'quiz' && (
          <div className="mb-2 flex gap-2">
            {detail.quiz && (
              <Link
                to={printLink(course.id, lesson.id)}
                state={{ openedFromPage: true }}
                className={buttonClass('outline', 'md', 'h-11 md:h-9')}
              >
                <Printer aria-hidden="true" className="h-4 w-4" /> In đề
              </Link>
            )}
            <Link
              ref={quizLinkRef}
              to={`/manage/courses/${course.id}/lessons/${lesson.id}/quiz`}
              className={buttonClass('primary', 'md', 'h-11 md:h-9')}
            >
              <Pencil aria-hidden="true" className="h-4 w-4" /> {detail.quiz ? editLabel('quiz') : 'Tạo quiz'}
            </Link>
          </div>
        )}
        {detail && tab !== 'quiz' && !editing && (
          <Button
            ref={mainButtonRef}
            className="mb-2 h-11 md:h-9"
            disabled={isOpening}
            onClick={() => (tab === 'lecture' ? void openEditor(false) : setIsEditingWords(true))}
          >
            <Pencil aria-hidden="true" className="h-4 w-4" />
            {isOpening ? 'Đang mở...' : editLabel(tab === 'lecture' ? 'bài giảng' : 'từ vựng')}
          </Button>
        )}
      </div>

      {editing && tab === 'lecture' ? (
        <LessonEditor
          lesson={editing.lesson}
          chapter={chapter}
          context={context}
          isTitleFirst={editing.isTitleFirst}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      ) : (
        <>
          <QueryStatus query={query} loading="Đang tải nội dung bài học..." fallback="Không tải được bài học." />
          {detail && tab === 'lecture' && (
            <div className="max-w-[76ch] space-y-4">
              <LessonVideo url={detail.videoUrl} title={detail.title} />
              {detail.contentMarkdown.trim() ? (
                <MarkdownRenderer content={detail.contentMarkdown} />
              ) : (
                <EmptyCard>Bài này chưa có nội dung.</EmptyCard>
              )}
            </div>
          )}
          {detail && tab === 'words' && (
            // The line above it is the one of the tabs.
            <div className="max-w-3xl [&>section]:border-t-0 [&>section]:pt-0">
              {detail.words.length > 0 ? (
                <LessonWordTable words={detail.words} language={detail.language} />
              ) : (
                <EmptyCard>Bài này chưa có từ vựng.</EmptyCard>
              )}
            </div>
          )}
          {detail && tab === 'quiz' && <QuizPreview lessonId={lesson.id} language={detail.language} />}
        </>
      )}

      {isEditingWords && (
        <LessonWordsEditor
          lesson={lesson}
          language={language}
          onClose={() => setIsEditingWords(false)}
          onDone={(message) => {
            setIsEditingWords(false);
            showSuccess(message);
            void refreshAll();
          }}
        />
      )}
    </div>
  );
}
