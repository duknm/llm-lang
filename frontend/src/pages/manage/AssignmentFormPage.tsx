// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm lựa chọn "Ghép đề từ câu có sẵn"
// 2026-12-30: không nhận nhầm bài cũ là bài vừa lưu; báo và bỏ được người đã rời lớp; tải bản mới lỗi thì giữ form; báo đang tải thay vì trang trắng
// 2026-12-29: tạo file, form giao bài về nhà, dùng cho cả giao mới và sửa

import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { ApiError, apiClient, getUserErrorMessage } from '@/api/client';
import { AssignmentFacts, AssignmentNote } from '@/components/AssignmentFacts';
import { DueField } from '@/components/manage/DueField';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Select, Textarea, buttonClass } from '@/components/ui/primitives';
import { GRACE_MS, formatDue } from '@/lib/assignments';
import { findDueProblem, quickDues, toDueAt, toDueInput } from '@/lib/dueTime';
import { homeworkLink, homeworkQuizLink, MIXED_QUESTIONS, useAssignment, useAssignments, useCourseQuizzes } from '@/lib/exercises';
import { STAYS_HERE, useLeaveGuard } from '@/lib/leaveGuard';
import { canMix } from '@/lib/quizMix';
import { searchText } from '@/lib/utils';
import { KEEP_FEEDBACK } from '@/pages/manage/ManageArea';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';
import type { Assignment, CourseLearners, CourseQuizSummary, UpsertAssignmentInput } from '@/types/api';

const MAX_TITLE = 200;
const MAX_NOTE = 500;
/** In the address and the list: questions written for this assignment only. */
const OWN_QUESTIONS = 'own';

interface Form {
  /** Null as long as it follows the chosen quiz. */
  title: string | null;
  isForWholeClass: boolean;
  learnerIds: string[];
  /** As in the field. */
  due: string;
  maxAttempts: number | null;
  allowLate: boolean;
  showAnswersAfterDue: boolean;
  note: string;
}

const newForm = (): Form => ({
  title: null,
  isForWholeClass: true,
  learnerIds: [],
  due: quickDues()[1].value,
  maxAttempts: 1,
  allowLate: true,
  showAnswersAfterDue: false,
  note: '',
});

const toForm = (assignment: Assignment): Form => ({
  title: assignment.title,
  isForWholeClass: assignment.isForWholeClass,
  learnerIds: [...assignment.learnerIds].sort(),
  due: toDueInput(new Date(assignment.dueAt)),
  maxAttempts: assignment.maxAttempts,
  allowLate: assignment.allowLate,
  showAnswersAfterDue: assignment.showAnswersAfterDue,
  note: assignment.note ?? '',
});

const isSameForm = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);

function Field({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {children}
    </fieldset>
  );
}

function Choice({ name, isChosen, onChoose, children }: {
  name: string;
  isChosen: boolean;
  onChoose: () => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink md:min-h-9">
      <input type="radio" name={name} checked={isChosen} onChange={onChoose} className="h-4 w-4 shrink-0" />
      <span>{children}</span>
    </label>
  );
}

/** Those of `chosen` who have left the class. Nobody while that is not certain: the API lists only the first of a big class. */
function findGone(query: UseQueryResult<CourseLearners>, chosen: string[]): string[] {
  const list = shownData(query);
  // What was kept from an earlier page may lack someone who has joined since.
  const isLoaded = !query.isFetching || query.isFetchedAfterMount;
  if (!list || !isLoaded || list.total > list.learners.length) return [];
  const present = new Set(list.learners.map(({ userId }) => userId));
  return chosen.filter((id) => !present.has(id));
}

function LearnerPicker({ query, chosen, gone, onChange }: {
  query: UseQueryResult<CourseLearners>;
  chosen: string[];
  /** See `findGone`. */
  gone: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const countRef = useRef<HTMLParagraphElement>(null);
  const learners = shownData(query)?.learners;
  const wanted = searchText(search.trim());
  const found = learners?.filter(({ displayName, email }) => searchText(`${displayName}\n${email}`).includes(wanted));
  const toggle = (id: string) => onChange((chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id]).sort());
  return (
    <div className="space-y-2">
      <QueryStatus query={query} loading="Đang tải danh sách lớp..." fallback="Không tải được danh sách lớp." />
      {learners?.length === 0 && <p className="text-sm text-ink-soft">Lớp chưa có người học nào để chọn.</p>}
      {learners && learners.length > 0 && (
        <>
          <Input
            type="search"
            aria-label="Tìm người học"
            placeholder="Tìm tên hoặc email..."
            className="h-11 md:h-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ul aria-label="Người học của lớp" className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {found!.map(({ userId, displayName, email }) => (
              <li key={userId}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-raised">
                  <input
                    type="checkbox"
                    checked={chosen.includes(userId)}
                    onChange={() => toggle(userId)}
                    className="h-4 w-4 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block break-words text-ink">{displayName}</span>
                    <span className="block break-all text-xs text-ink-muted">{email}</span>
                  </span>
                </label>
              </li>
            ))}
            {found!.length === 0 && <li className="px-3 py-3 text-sm text-ink-muted">Không có ai khớp.</li>}
          </ul>
        </>
      )}
      {gone.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusText tone="warning" role="status">
            {gone.length} người đã chọn không còn trong lớp.
          </StatusText>
          <Button
            type="button"
            variant="outline"
            className="h-11 md:h-9"
            onClick={() => {
              // This button goes away.
              countRef.current?.focus();
              onChange(chosen.filter((id) => !gone.includes(id)));
            }}
          >
            Bỏ khỏi danh sách
          </Button>
        </div>
      )}
      <p ref={countRef} tabIndex={-1} role="status" className="text-sm text-ink-soft">
        Đã chọn {chosen.length - gone.length} người
      </p>
    </div>
  );
}

function QuizChoice({ quizzes, value, onChange }: {
  quizzes: CourseQuizSummary[] | undefined;
  value: string;
  onChange: (value: string) => void;
}) {
  const chapters = [...new Map(quizzes?.map(({ chapterId, chapterTitle }) => [chapterId, chapterTitle]))];
  return (
    <label className="block space-y-2 text-sm font-medium text-ink">
      <span>Làm bài gì</span>
      <Select className="h-11 md:h-9" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Chọn quiz...</option>
        <option value={OWN_QUESTIONS}>Soạn đề riêng</option>
        {canMix(quizzes) && <option value={MIXED_QUESTIONS}>Ghép đề từ câu có sẵn</option>}
        {chapters.map(([id, title]) => (
          <optgroup key={id} label={title}>
            {quizzes!
              .filter(({ chapterId }) => chapterId === id)
              .map((quiz) => (
                <option key={quiz.lessonId} value={quiz.lessonId}>
                  {quiz.title}
                </option>
              ))}
          </optgroup>
        ))}
      </Select>
    </label>
  );
}

/** Both for a new assignment and for a change to `assignment`, which is the one that was loaded when the page opened. */
function AssignmentForm({ assignment, onReloaded }: {
  assignment: Assignment | null;
  /** The author has given up the changes for this newer version. */
  onReloaded?: (assignment: Assignment) => void;
}) {
  const manage = useManagedCourse();
  const { course, showSuccess, showWriteError, isUnconfirmed, refreshAll } = manage;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [initial] = useState(() => (assignment ? toForm(assignment) : newForm()));
  const [form, setForm] = useState(initial);
  const [hasTried, setHasTried] = useState(false);
  const change = (changes: Partial<Form>) => setForm((prev) => ({ ...prev, ...changes }));

  const exercisesLink = `/manage/courses/${course.id}/exercises`;
  const assignmentsQuery = useAssignments(course.id);

  const quizzesQuery = useCourseQuizzes(course.id);
  const quizzes = shownData(quizzesQuery)?.quizzes;
  const learnerCount = shownData(quizzesQuery)?.learnerCount;
  const wantedSource = assignment ? '' : searchParams.get('lesson') ?? '';
  const isMixed = wantedSource === MIXED_QUESTIONS && canMix(quizzes);
  const isOwn = wantedSource === OWN_QUESTIONS || isMixed;
  const lesson = quizzes?.find(({ lessonId }) => lessonId === wantedSource);
  const source = isOwn ? wantedSource : lesson?.lessonId ?? '';
  // The number of questions and minutes, for the preview.
  const quizQuery = useQuery({
    queryKey: ['manage-quiz-view', lesson?.lessonId],
    queryFn: () => apiClient.getManageQuiz(lesson!.lessonId),
    enabled: lesson !== undefined,
  });
  const quiz = lesson ? shownData(quizQuery) : undefined;

  const classKey = ['manage-course-learners', course.id];
  const classQuery = useQuery({
    queryKey: classKey,
    queryFn: () => apiClient.getCourseLearners(course.id),
    enabled: !form.isForWholeClass,
  });
  const gone = form.isForWholeClass ? [] : findGone(classQuery, form.learnerIds);

  const title = form.title ?? lesson?.title ?? '';
  const stored = assignment?.dueAt;
  const dueProblem = findDueProblem(form.due, stored);
  const isDirty = !isSameForm(form, initial);

  const input = (): UpsertAssignmentInput => ({
    title: title.trim(),
    note: form.note.trim() || null,
    dueAt: toDueAt(form.due, stored),
    maxAttempts: form.maxAttempts,
    allowLate: form.allowLate,
    showAnswersAfterDue: form.showAnswersAfterDue,
    isForWholeClass: form.isForWholeClass,
    ...(!form.isForWholeClass && { learnerIds: form.learnerIds }),
    ...(assignment ? { version: assignment.version } : lesson && { sourceLessonId: lesson.lessonId }),
  });

  const release = useLeaveGuard(isDirty, () => 'Bài tập chưa được lưu, rời trang là mất phần vừa điền. Vẫn rời đi?');
  const mutationKey = ['change-assignment', course.id];
  const save = useMutation({
    mutationKey,
    // The assignments that were there before: after a lost answer, a new one shows that it was saved. Null if not known.
    mutationFn: ({ sent }: { sent: UpsertAssignmentInput; knownIds: string[] | null }) =>
      assignment ? apiClient.updateAssignment(assignment.id, sent) : apiClient.createAssignment(course.id, sent),
    onSuccess: (saved) => {
      showSuccess(
        assignment
          ? 'Đã lưu bài tập.'
          : saved.assignedAt
            ? `Đã giao bài "${saved.title}".`
            : 'Đã lưu nháp. Soạn đề, lưu lại, rồi bấm "Giao bài".'
      );
      void refreshAll();
    },
    onError: (error) => {
      showWriteError(error, 'Không lưu được bài tập.');
      // Perhaps someone has left the class.
      if (error instanceof ApiError && error.status === 400) void queryClient.invalidateQueries({ queryKey: classKey });
    },
  });
  // Not a refetch, which would wait for the network to come back.
  const reload = useMutation({
    mutationFn: () => apiClient.getAssignment(assignment!.id),
    onSuccess: (fresh) => {
      release();
      queryClient.setQueryData(['manage-assignment', fresh.id], fresh);
      onReloaded?.(fresh);
    },
  });

  const problems = [
    !assignment && !source && 'Hãy chọn làm bài gì.',
    !title.trim() && 'Hãy nhập tên bài.',
    !form.isForWholeClass && form.learnerIds.length === 0 && 'Hãy chọn ít nhất một người.',
    gone.length > 0 && 'Có người đã chọn không còn trong lớp, hãy bỏ họ khỏi danh sách.',
    dueProblem,
  ].filter((problem): problem is string => Boolean(problem));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setHasTried(true);
    if (problems.length > 0) return;
    // A second click can come before the button is drawn as locked.
    if (queryClient.isMutating({ mutationKey }) > 0) return;
    save.mutate(
      {
        sent: input(),
        knownIds:
          assignmentsQuery.isSuccess && !assignmentsQuery.isFetching ? assignmentsQuery.data.map(({ id }) => id) : null,
      },
      {
        onSuccess: (saved) => {
          release();
          const to = saved.assignedAt || assignment ? homeworkLink(course.id, saved.id) : homeworkQuizLink(course.id, saved.id, isMixed);
          navigate(to, { replace: true, state: KEEP_FEEDBACK });
        },
      }
    );
  };

  const sent = save.isError ? save.variables : undefined;
  const isLost = save.isError && !(save.error instanceof ApiError);
  const knownIds = !assignment && isLost && sent ? sent.knownIds : undefined;
  const twin =
    sent && knownIds
      ? assignmentsQuery.data?.find(
          (item) =>
            !knownIds.includes(item.id) &&
            item.title === sent.sent.title &&
            Date.parse(item.dueAt) === Date.parse(sent.sent.dueAt)
        )
      : undefined;
  const isConflict = save.error instanceof ApiError && save.error.status === 409;
  const isLocked = save.isPending || isUnconfirmed(assignmentsQuery) || twin !== undefined;

  const dueAhead = new Date(form.due).getTime();
  const wasOver = Boolean(stored && Date.parse(stored) <= Date.now());
  const canSeeAlready = assignment !== null && assignment.showAnswersAfterDue && wasOver && assignment.learnersWithAttempts > 0;
  const submitLabel = assignment ? 'Lưu thay đổi' : isOwn ? 'Lưu nháp và soạn đề' : 'Giao bài';

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] xl:gap-12">
      <form aria-label="Bài tập về nhà" noValidate onSubmit={submit} className="min-w-0 max-w-2xl">
        <fieldset disabled={save.isPending || reload.isPending} className="min-w-0 space-y-6">
          {course.status === 'Draft' && (
            <StatusText tone="warning">Khóa đang là bản nháp: học viên chưa thấy bài tập cho tới khi khóa được xuất bản.</StatusText>
          )}
          {assignment ? (
            <p className="text-sm text-ink-soft">
              {assignment.questionCount > 0 ? `Đề có ${assignment.questionCount} câu.` : 'Bài này chưa có đề.'} Đề của bài về nhà là
              bản riêng, sửa ở nút "Sửa đề" của trang bài.
            </p>
          ) : (
            <div className="space-y-2">
              <QuizChoice
                quizzes={quizzes}
                value={source}
                onChange={(value) =>
                  setSearchParams(value ? { lesson: value } : {}, { replace: true, preventScrollReset: true, state: STAYS_HERE })
                }
              />
              <QueryStatus query={quizzesQuery} loading="Đang tải các quiz của khóa..." fallback="Không tải được các quiz của khóa." />
              {lesson && (
                <p className="text-sm text-ink-soft">
                  Bài về nhà dùng một bản chép của quiz này. Sau đó sửa quiz trong chương thì đề đã giao không đổi.
                </p>
              )}
              {isOwn && (
                <p className="text-sm text-ink-soft">
                  {isMixed
                    ? 'Lưu xong sẽ mở trang soạn đề để lấy câu ngẫu nhiên từ các quiz trong chương. Có đề rồi mới giao được.'
                    : 'Lưu xong sẽ mở trang soạn đề. Có đề rồi mới giao được.'}
                </p>
              )}
              {quizzes && wantedSource && !source && (
                <StatusText tone="warning">
                  {wantedSource === MIXED_QUESTIONS
                    ? 'Chưa ghép đề được: khóa chưa có câu nào trong quiz của các bài, hoặc máy chủ còn chạy bản cũ.'
                    : 'Quiz đã chọn không còn trong khóa, hãy chọn bài khác.'}
                </StatusText>
              )}
            </div>
          )}

          <label className="block space-y-2 text-sm font-medium text-ink">
            <span>Tên bài</span>
            <Input
              className="h-11 md:h-9"
              maxLength={MAX_TITLE}
              value={title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>

          <Field legend="Giao cho ai">
            <Choice name="audience" isChosen={form.isForWholeClass} onChoose={() => change({ isForWholeClass: true })}>
              Cả lớp{learnerCount !== undefined && ` (${learnerCount} người)`}, kể cả người vào lớp trước hạn nộp
            </Choice>
            <Choice name="audience" isChosen={!form.isForWholeClass} onChoose={() => change({ isForWholeClass: false })}>
              Chọn từng người
            </Choice>
            {!form.isForWholeClass && (
              <LearnerPicker query={classQuery} chosen={form.learnerIds} gone={gone} onChange={(learnerIds) => change({ learnerIds })} />
            )}
          </Field>

          <DueField label="Hạn nộp" value={form.due} stored={stored} onChange={(due) => change({ due })} />
          {canSeeAlready && dueAhead > Date.now() && (
            <StatusText tone="warning">
              Hạn cũ đã qua nên người đã nộp có thể đã xem đáp án. Dời hạn thì họ làm lại được nếu còn lượt.
            </StatusText>
          )}

          <label className="block space-y-2 text-sm font-medium text-ink">
            <span>Số lần làm</span>
            <Select
              className="h-11 max-w-xs md:h-9"
              value={form.maxAttempts ?? ''}
              onChange={(e) => change({ maxAttempts: e.target.value ? Number(e.target.value) : null })}
            >
              {/* Something else may have been set through the API. */}
              {[...new Set([1, 2, 3, ...(initial.maxAttempts ? [initial.maxAttempts] : [])])].map((count) => (
                <option key={count} value={count}>
                  {count} lần
                </option>
              ))}
              <option value="">Không giới hạn</option>
            </Select>
          </label>

          <Field legend="Nộp trễ">
            <Choice name="late" isChosen={form.allowLate} onChoose={() => change({ allowLate: true })}>
              Cho nộp trễ một lần nếu trước hạn chưa nộp, có ghi "Nộp trễ"
            </Choice>
            <Choice name="late" isChosen={!form.allowLate} onChoose={() => change({ allowLate: false })}>
              Không nhận bài sau hạn
            </Choice>
          </Field>

          <Field legend="Học viên xem đáp án khi nào">
            <Choice name="answers" isChosen={!form.showAnswersAfterDue} onChoose={() => change({ showAnswersAfterDue: false })}>
              Ngay sau khi nộp
            </Choice>
            <Choice name="answers" isChosen={form.showAnswersAfterDue} onChoose={() => change({ showAnswersAfterDue: true })}>
              Sau hạn nộp
            </Choice>
            {!form.showAnswersAfterDue && form.maxAttempts !== 1 && (
              <StatusText tone="warning">Học viên xem đáp án xong vẫn làm lại được, vì bài cho làm nhiều lần.</StatusText>
            )}
            {form.showAnswersAfterDue && isMixed && (
              <StatusText tone="warning">
                Học viên vẫn xem được đáp án của các câu này nếu làm quiz gốc trong chương. Muốn giấu hẳn thì soạn đề riêng.
              </StatusText>
            )}
            {form.showAnswersAfterDue && lesson && (
              <StatusText tone="warning">
                Học viên vẫn làm được quiz này trong chương và xem đáp án ở đó. Muốn giấu hẳn thì soạn đề riêng.
              </StatusText>
            )}
          </Field>

          <label className="block space-y-2 text-sm font-medium text-ink">
            <span>Lời dặn (không bắt buộc)</span>
            <Textarea rows={3} maxLength={MAX_NOTE} value={form.note} onChange={(e) => change({ note: e.target.value })} />
          </label>

          {hasTried && problems.length > 0 && (
            <div role="alert">
              <StatusText tone="danger">{problems.join(' ')}</StatusText>
            </div>
          )}
          {twin && (
            <div role="alert">
              <StatusText tone="warning">
                Mất phản hồi, nhưng bài đã được lưu.{' '}
                <Link
                  to={homeworkLink(course.id, twin.id)}
                  onClick={release}
                  className="font-semibold underline"
                >
                  Mở bài vừa lưu
                </Link>
              </StatusText>
            </div>
          )}
          {save.error && !twin && (
            <div role="alert" className="space-y-2">
              {knownIds !== null ? (
                <StatusText tone="danger">{getUserErrorMessage(save.error, 'Không lưu được bài tập.')}</StatusText>
              ) : (
                <StatusText tone="warning">
                  Không chắc bài đã được lưu. Hãy xem danh sách bài tập trước khi giao lại.{' '}
                  <Link to={exercisesLink} className="font-semibold underline">
                    Xem danh sách bài tập
                  </Link>
                </StatusText>
              )}
              {isConflict && onReloaded && (
                <Button type="button" variant="outline" className="h-11 md:h-9" onClick={() => reload.mutate()}>
                  {reload.isPending ? 'Đang tải bản mới...' : 'Bỏ phần vừa sửa, tải bản mới'}
                </Button>
              )}
              {reload.error && (
                <StatusText tone="danger">{getUserErrorMessage(reload.error, 'Không tải được bản mới.')}</StatusText>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="lg" type="submit" disabled={isLocked}>
              {save.isPending ? 'Đang lưu...' : submitLabel}
            </Button>
            <Link
              to={assignment ? homeworkLink(course.id, assignment.id) : exercisesLink}
              className={buttonClass('outline', 'lg')}
            >
              Hủy
            </Link>
          </div>
        </fieldset>
      </form>

      <section aria-labelledby="preview-heading" className="min-w-0 space-y-3 rounded-xl border border-dashed border-line-strong p-4">
        <h3 id="preview-heading" className="text-sm font-semibold text-ink-soft">Học viên sẽ thấy</h3>
        <div>
          <p className="break-words text-lg font-bold text-ink">{title.trim() || 'Tên bài'}</p>
          <p className="break-words text-sm text-ink-soft">{course.title}</p>
        </div>
        {!Number.isNaN(dueAhead) && <p className="font-semibold text-ink">Hạn nộp: {formatDue(new Date(dueAhead).toISOString())}</p>}
        {form.note.trim() && <AssignmentNote note={form.note.trim()} />}
        <AssignmentFacts
          terms={{
            questionCount: assignment ? assignment.questionCount || null : quiz?.questions.length ?? null,
            passPercent: assignment ? assignment.passPercent : quiz?.passPercent ?? null,
            timeLimitMinutes: assignment ? assignment.timeLimitMinutes : quiz?.timeLimitMinutes ?? null,
            maxAttempts: form.maxAttempts,
            attemptCount: 0,
            allowLate: form.allowLate,
            answersOpenAt:
              form.showAnswersAfterDue && !Number.isNaN(dueAhead) ? new Date(dueAhead + GRACE_MS).toISOString() : null,
          }}
        />
      </section>
    </div>
  );
}

function EditForm({ assignmentId }: { assignmentId: string }) {
  const query = useAssignment(assignmentId);
  const loaded = shownData(query);
  /** Loading it again in the background must not replace what is being typed. */
  const [opened, setOpened] = useState<Assignment | null>(null);
  if (!opened && loaded && !query.isFetching) setOpened(loaded);
  if (opened) return <AssignmentForm key={opened.version} assignment={opened} onReloaded={setOpened} />;
  // An old copy is being brought up to date.
  if (loaded) return <p role="status" className="py-6 text-center text-sm text-ink-muted">Đang tải bài tập...</p>;
  return (
    <QueryStatus
      query={query}
      loading="Đang tải bài tập..."
      fallback="Không tải được bài tập."
      notFound="Bài tập này không còn, có thể đã được thu hồi."
    />
  );
}

export function AssignmentFormPage() {
  const { assignmentId } = useParams();
  const { course } = useManagedCourse();
  return (
    <div className="w-full max-w-7xl space-y-5 px-4 py-4 sm:px-6">
      <div>
        <Link
          to={assignmentId ? homeworkLink(course.id, assignmentId) : `/manage/courses/${course.id}/exercises`}
          className={buttonClass('ghost', 'md', '-ml-3 h-11 px-3 md:h-9')}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> {assignmentId ? 'Về trang của bài' : 'Mọi bài tập'}
        </Link>
        <h2 className="text-xl font-bold text-ink">{assignmentId ? 'Sửa bài về nhà' : 'Giao bài về nhà'}</h2>
      </div>
      {assignmentId ? <EditForm key={assignmentId} assignmentId={assignmentId} /> : <AssignmentForm assignment={null} />}
    </div>
  );
}
