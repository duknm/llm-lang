// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file, trang xem trước và in đề của bài học hoặc bài về nhà

import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { apiClient } from '@/api/client';
import { QuizPaper } from '@/components/manage/QuizPaper';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Select, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { assignmentQuizId } from '@/lib/assignments';
import { homeworkLink } from '@/lib/exercises';
import { isSameQuiz, MAX_TIME_LIMIT, readQuizFormDraft, toQuizForm } from '@/lib/quizForm';
import { ANSWER_PARTS, arrangeOptions, listeningNumbers, printedPictures, reloadPictures, waitForPaper } from '@/lib/quizPaper';
import type { AnswerPart } from '@/lib/quizPaper';
import type { Language, ManageQuiz } from '@/types/api';

/**
 * Only on this page, which takes it away again. The boxes in the margin take the place of the date, title and web address
 * that Chrome and Edge print there. Without the total: with the answers it would count their pages too.
 */
const PAGE_STYLE = `
@page {
  size: A4;
  margin: 15mm;
  @top-left { content: ''; }
  @bottom-center { content: 'Trang ' counter(page); font: 9pt Inter, sans-serif; color: #000; }
}
@media print { html, body { background: #fff !important; } }
`;

function PrintPreview({ quiz, name, language, hasDraft }: {
  quiz: ManageQuiz;
  name: string;
  language: Language | null;
  /** Something is written on this device that is not in `quiz`. */
  hasDraft: boolean;
}) {
  const [title, setTitle] = useState(name);
  const [minutes, setMinutes] = useState(String(quiz.timeLimitMinutes ?? ''));
  const [hasNameLine, setHasNameLine] = useState(true);
  const [isLarge, setIsLarge] = useState(false);
  const [answerPart, setAnswerPart] = useState<AnswerPart>('none');
  /** Of the last look at the paper; null while something is still loading. */
  const [state, setState] = useState<{ broken: string[]; lacksFont: boolean } | null>(null);
  /** Raised to draw all pictures again. */
  const [attempt, setAttempt] = useState(0);
  const paperRef = useRef<HTMLDivElement>(null);

  const readMinutes = Number(minutes);
  const hasMinutesProblem = minutes.trim() !== '' && !(Number.isInteger(readMinutes) && readMinutes >= 1 && readMinutes <= MAX_TIME_LIMIT);
  const hasExplanations = answerPart === 'explained';
  const pictures = useMemo(() => printedPictures(quiz, hasExplanations), [quiz, hasExplanations]);
  const listening = listeningNumbers(quiz);

  useEffect(() => {
    let isOver = false;
    setState(null);
    void waitForPaper(paperRef.current!, [...pictures.keys()]).then((result) => {
      if (isOver) return;
      arrangeOptions(paperRef.current!);
      setState(result);
    });
    return () => {
      isOver = true;
    };
    // Another part or size can need letters that no font file was loaded for yet.
  }, [pictures, answerPart, isLarge, language, attempt]);

  useEffect(() => {
    const before = document.title;
    return () => {
      document.title = before;
    };
  }, []);
  // What the browser suggests as the name of the PDF.
  useEffect(() => {
    document.title = title.trim() || name;
  }, [title, name]);

  const reload = async () => {
    setState(null);
    await reloadPictures(state!.broken);
    setAttempt((count) => count + 1);
  };

  const checkbox = 'flex min-h-11 items-center gap-2 text-sm lg:min-h-9';
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] print:block">
      <style>{PAGE_STYLE}</style>
      <section aria-label="Tùy chọn in" className="space-y-4 lg:sticky lg:top-4 print:hidden">
        <label className="block space-y-1 text-sm font-medium">
          <span>Tên đề (chỉ cho bản in)</span>
          <Input className="h-11 lg:h-9" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Thời gian làm bài (phút)</span>
          <Input
            type="number"
            min={1}
            max={MAX_TIME_LIMIT}
            className="h-11 lg:h-9"
            placeholder="Không in dòng này"
            aria-invalid={hasMinutesProblem || undefined}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
          {hasMinutesProblem && (
            <StatusText tone="warning">Nhập số nguyên từ 1 đến {MAX_TIME_LIMIT}. Chưa đúng thì dòng này không được in.</StatusText>
          )}
        </label>
        <label className={checkbox}>
          <input type="checkbox" className="h-4 w-4" checked={hasNameLine} onChange={(e) => setHasNameLine(e.target.checked)} />
          Dòng Họ tên, Lớp, Điểm
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Cỡ chữ</span>
          <Select className="h-11 lg:h-9" value={isLarge ? 'large' : ''} onChange={(e) => setIsLarge(e.target.value === 'large')}>
            <option value="">Vừa</option>
            <option value="large">To</option>
          </Select>
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Phần đáp án</span>
          <Select className="h-11 lg:h-9" value={answerPart} onChange={(e) => setAnswerPart(e.target.value as AnswerPart)}>
            {Object.entries(ANSWER_PARTS).map(([part, label]) => (
              <option key={part} value={part}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        {answerPart !== 'none' && <p className="text-xs text-ink-muted">Đáp án bắt đầu ở trang mới, sau phần đề.</p>}

        {hasDraft && (
          <StatusText tone="warning">Trên máy này còn bản nháp chưa lưu của đề. Bản in lấy từ bản đã lưu, không có phần đang sửa.</StatusText>
        )}
        {listening.length > 0 && (
          <StatusText tone="warning">
            Đề có {listening.length} câu nghe (câu {listening.join(', ')}). Bản in ghi "(câu nghe)", chữ cần đọc nằm ở phần đáp án
            {answerPart === 'none' && ', hiện đang chọn không in'}.
          </StatusText>
        )}
        {state?.lacksFont && (
          <StatusText tone="warning">Có font chữ chưa tải được nên chữ có thể khác kiểu. Kiểm tra mạng rồi tải lại trang.</StatusText>
        )}
        {state && state.broken.length > 0 && (
          <div role="alert" className="space-y-2">
            <StatusText tone="danger">
              Không tải được hình ở: {[...new Set(state.broken.flatMap((path) => pictures.get(path) ?? []))].join('; ')}. In bây giờ thì
              thiếu hình.
            </StatusText>
            <Button variant="outline" className="h-11 lg:h-9" onClick={() => void reload()}>
              Tải lại hình
            </Button>
          </div>
        )}
        <div className="space-y-2">
          <Button size="lg" className="w-full" disabled={!state} onClick={() => window.print()}>
            <Printer aria-hidden="true" className="h-4 w-4" /> In
          </Button>
          <p role="status" className="text-xs text-ink-muted">
            {state
              ? 'Chỗ sang trang xem trong hộp thoại in. Muốn có file PDF thì chọn "Lưu dưới dạng PDF" ở đó.'
              : 'Đang tải hình và font chữ...'}
          </p>
          <p className="text-xs text-ink-muted">
            Nếu bản in có ngày giờ hay địa chỉ web thì tắt "Đầu trang và chân trang" trong hộp thoại in.
          </p>
        </div>
      </section>

      {/* As wide as the paper: on a small screen it scrolls in here. */}
      <div role="region" aria-label="Xem trước bản in" tabIndex={0} className="min-w-0 overflow-x-auto print:overflow-visible">
        <div ref={paperRef} key={attempt} className="mx-auto w-[210mm] print:w-auto">
          <QuizPaper
            quiz={quiz}
            title={title.trim()}
            minutes={minutes.trim() === '' || hasMinutesProblem ? null : readMinutes}
            hasNameLine={hasNameLine}
            isLarge={isLarge}
            answerPart={answerPart}
            language={language}
          />
        </div>
      </div>
    </div>
  );
}

/** Prints the saved quiz of a lesson, or the saved questions of homework. Outside the frame of the web. */
export function QuizPrintPage() {
  const { courseId, lessonId, assignmentId } = useParams() as { courseId: string; lessonId?: string; assignmentId?: string };
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const ownerId = assignmentId ? assignmentQuizId(assignmentId) : lessonId!;

  const courseQuery = useQuery({ queryKey: ['manage-course-detail', courseId], queryFn: () => apiClient.getManageCourseDetail(courseId) });
  const languagesQuery = useQuery({ queryKey: ['languages'], queryFn: () => apiClient.getLanguages() });
  const assignmentQuery = useQuery({
    queryKey: ['manage-assignment', assignmentId],
    queryFn: () => apiClient.getAssignment(assignmentId!),
    enabled: assignmentId !== undefined,
  });
  const quizQuery = useQuery({
    queryKey: ['manage-quiz-view', ownerId],
    queryFn: () => (assignmentId ? apiClient.getAssignmentQuiz(assignmentId) : apiClient.getManageQuiz(lessonId!)),
  });
  const course = shownData(courseQuery);
  const quiz = shownData(quizQuery);
  const title = assignmentId
    ? shownData(assignmentQuery)?.title
    : course?.chapters.flatMap(({ lessons }) => lessons).find(({ id }) => id === lessonId)?.title;
  const language = shownData(languagesQuery)?.find(({ code }) => code === course?.languageCode) ?? null;
  // Without its font the preview would be another one than the print.
  const isLanguageKnown = course && (course.languageCode === null || !languagesQuery.isPending);

  const hasDraft = useMemo(() => {
    const draft = quiz && readQuizFormDraft(user!.id, ownerId);
    return Boolean(draft && !isSameQuiz(draft.content, toQuizForm(quiz)));
  }, [quiz, user, ownerId]);

  const isGoingBack = useRef(false);
  const goBack = (event: MouseEvent) => {
    if (!location.state?.openedFromPage || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    // Going back takes a moment: a second click must not go back twice.
    if (isGoingBack.current) return;
    isGoingBack.current = true;
    navigate(-1);
  };

  let content: ReactNode;
  if (quiz && title !== undefined && isLanguageKnown) {
    content = (
      <>
        {[quizQuery, languagesQuery].some(({ error }) => error) && (
          <div className="print:hidden">
            <QueryStatus query={quizQuery} loading="" fallback="Không tải được đề." />
            {course.languageCode !== null && (
              <QueryStatus query={languagesQuery} loading="" fallback="Không tải được font chữ của ngôn ngữ." />
            )}
          </div>
        )}
        <PrintPreview key={ownerId} quiz={quiz} name={title} language={language} hasDraft={hasDraft} />
      </>
    );
  } else if (quiz === null) {
    content = <StatusText tone="warning" role="status">Bài này chưa có đề đã lưu để in.</StatusText>;
  } else if (course && !assignmentId && quiz && title === undefined) {
    content = <StatusText tone="warning" role="status">Không tìm thấy bài học này trong khóa. Có thể đã bị xóa.</StatusText>;
  } else {
    const failed = [courseQuery, quizQuery, ...(assignmentId ? [assignmentQuery] : [])].find(({ error }) => error);
    content = (
      <QueryStatus query={failed ?? quizQuery} loading="Đang tải đề..." fallback="Không tải được đề." notFound="Không tìm thấy đề này." />
    );
  }

  return (
    <div className="min-h-screen bg-page text-ink print:min-h-0 print:bg-white">
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-4 sm:px-6 print:m-0 print:max-w-none print:p-0">
        <header className="print:hidden">
          <Link
            to={assignmentId ? homeworkLink(courseId, assignmentId) : `/manage/courses/${courseId}?lesson=${lessonId}&tab=quiz`}
            onClick={goBack}
            className={buttonClass('ghost', 'lg', '-ml-3 px-3')}
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Quay lại
          </Link>
          <h1 className="text-xl font-bold">In đề</h1>
        </header>
        {content}
      </div>
    </div>
  );
}
