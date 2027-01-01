// LỊCH SỬ THAY ĐỔI
// 2027-01-01: nút "In đề" khi bài đã có đề
// 2026-12-30: gia hạn cho người vào lớp sau hạn xong thì focus về tiêu đề danh sách
// 2026-12-29: tạo file, theo dõi một bài về nhà: ai nộp đúng hạn, trễ, chưa nộp; gia hạn, giao, thu hồi

import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, ArrowLeft, CheckCircle2, CircleAlert, Clock, Pencil, Printer, Send, Trash2, TriangleAlert } from 'lucide-react';
import { apiClient } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { ResultTiles, useClassQuestions } from '@/components/manage/ClassResults';
import type { Tile } from '@/components/manage/ClassResults';
import { ExtendDueDialog } from '@/components/manage/ExtendDueDialog';
import type { ExtendedLearner } from '@/components/manage/ExtendDueDialog';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Card, buttonClass } from '@/components/ui/primitives';
import { GRACE_MS, durationText, formatDue, useNow, useReloadAt } from '@/lib/assignments';
import { homeworkLink, homeworkPrintLink, homeworkQuizLink, homeworkTakerLink, useAssignment, useAssignmentResults } from '@/lib/exercises';
import { cn } from '@/lib/utils';
import { KEEP_FEEDBACK } from '@/pages/manage/ManageArea';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';
import type { Assignment, AssignmentLearner, AssignmentResults, AssignmentStatus } from '@/types/api';

const STATUS: Record<AssignmentStatus, { label: string; Icon: typeof Clock; className: string }> = {
  Overdue: { label: 'Quá hạn, chưa nộp', Icon: TriangleAlert, className: 'text-danger' },
  Waiting: { label: 'Chưa nộp', Icon: Clock, className: 'text-ink-soft' },
  Late: { label: 'Nộp trễ', Icon: CircleAlert, className: 'text-warning' },
  OnTime: { label: 'Đúng hạn', Icon: CheckCircle2, className: 'text-success' },
};

const tilesOf = (results: AssignmentResults): Tile[] => {
  const { learnerCount, submittedLearners: submitted, lateLearners, overdueLearners } = results;
  const missing = learnerCount - submitted;
  return [
    {
      label: 'Đã nộp',
      value: `${submitted}/${learnerCount}`,
      note: lateLearners > 0 ? `${lateLearners} người nộp trễ` : 'Không ai nộp trễ',
    },
    {
      label: 'Chưa nộp',
      value: String(missing),
      note:
        overdueLearners > 0
          ? `${overdueLearners} người đã quá hạn`
          : missing > 0
            ? 'Vẫn còn hạn'
            : learnerCount > 0
              ? 'Mọi người đã nộp'
              : 'Chưa giao cho ai',
    },
    {
      label: 'Điểm trung bình',
      value: submitted > 0 ? `${results.averageScorePercent}%` : '–',
      note:
        submitted > 0 ? `cao nhất ${results.highestScorePercent}%, thấp nhất ${results.lowestScorePercent}%` : 'Chưa ai nộp',
    },
  ];
};

function LearnerRow({ learner, link, onExtend }: {
  learner: AssignmentLearner;
  /** To the latest attempt; null without one. */
  link: string | null;
  onExtend: () => void;
}) {
  const { label, Icon, className } = STATUS[learner.status];
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-52">
        <p className="break-words font-semibold text-ink" title={learner.email}>
          {learner.displayName}
        </p>
        <p className={cn('flex items-center gap-1.5 font-medium', className)}>
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0" /> {label}
        </p>
        <p className="text-xs text-ink-muted">
          {learner.submittedAt && `${formatDue(learner.submittedAt)} · ${learner.attemptCount} lần làm`}
        </p>
        {learner.hasOwnDueAt && (
          <p className="flex items-center gap-1.5 text-xs text-ink-soft">
            <AlarmClock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> Hạn riêng: {formatDue(learner.dueAt)}
          </p>
        )}
      </div>
      {learner.scorePercent !== null && (
        <p className="text-right">
          <strong className="block tabular-nums text-ink">{learner.scorePercent}%</strong>{' '}
          <span className={cn('text-xs', learner.passed ? 'text-success' : 'text-danger')}>{learner.passed ? 'Đạt' : 'Chưa đạt'}</span>
        </p>
      )}
      <div className="flex w-full gap-2 sm:w-auto">
        {link && (
          <Link
            to={link}
            // Tells that the previous history entry is this page.
            state={{ openedFromPage: true }}
            className={buttonClass('outline', 'sm', 'h-11 flex-1 whitespace-nowrap md:h-9')}
          >
            Xem bài làm <span className="sr-only">của {learner.displayName}</span>
          </Link>
        )}
        <Button variant="outline" size="sm" className="h-11 flex-1 whitespace-nowrap md:h-9" onClick={onExtend}>
          Gia hạn <span className="sr-only">cho {learner.displayName}</span>
        </Button>
      </div>
    </li>
  );
}

function Learners({ results, assignment, courseId, headingRef, onExtend }: {
  results: AssignmentResults;
  assignment: Assignment;
  courseId: string;
  headingRef: RefObject<HTMLHeadingElement>;
  onExtend: (learner: ExtendedLearner) => void;
}) {
  const { learners, learnerCount, joinedAfterDue } = results;
  return (
    <section aria-labelledby="learners-heading" className="min-w-0 space-y-3">
      <h2 ref={headingRef} tabIndex={-1} id="learners-heading" className="text-lg font-bold text-ink">
        Học viên được giao ({learnerCount})
      </h2>
      {learnerCount > learners.length && (
        <StatusText tone="warning">
          Đang hiện {learners.length}/{learnerCount} người. Các con số khác tính trên mọi người được giao.
        </StatusText>
      )}
      {learners.length === 0 ? (
        <EmptyCard pose="sleepy">
          {assignment.isForWholeClass ? 'Lớp chưa có người học nào. Ai vào lớp trước hạn nộp sẽ thấy bài này.' : 'Những người được chọn không còn trong lớp.'}
        </EmptyCard>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {learners.map((learner) => (
              <LearnerRow
                key={learner.userId}
                learner={learner}
                link={learner.latestAttemptId && homeworkTakerLink(courseId, assignment.id, learner.userId, learner.latestAttemptId)}
                onExtend={() => onExtend(learner)}
              />
            ))}
          </ul>
        </Card>
      )}
      {joinedAfterDue.length > 0 && (
        <div className="space-y-2 rounded-xl border border-dashed border-line-strong p-4 text-sm">
          <h3 className="font-semibold text-ink">Vào lớp sau hạn ({joinedAfterDue.length})</h3>
          <p className="text-ink-soft">Không được tính là được giao. Gia hạn thì họ thấy bài và làm được.</p>
          <ul className="divide-y divide-line">
            {joinedAfterDue.map((learner) => (
              <li key={learner.userId} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 break-words text-ink" title={learner.email}>
                  {learner.displayName}
                </span>
                <Button variant="outline" size="sm" className="h-11 shrink-0 md:h-9" onClick={() => onExtend(learner)}>
                  Gia hạn <span className="sr-only">cho {learner.displayName}</span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const withdrawQuestion = ({ title, assignedAt, learnersWithAttempts }: Assignment) =>
  assignedAt === null
    ? `Xóa bản nháp "${title}"? Đề đã soạn cũng mất.`
    : `Thu hồi bài "${title}"? ${
        learnersWithAttempts > 0
          ? `Bài làm của ${learnersWithAttempts} người đã nộp sẽ bị xóa, không lấy lại được.`
          : 'Chưa ai nộp bài này. Học viên sẽ không thấy bài nữa.'
      }`;

function Tracking({ assignment }: { assignment: Assignment }) {
  const manage = useManagedCourse();
  const { course, refreshAll, showSuccess, showWriteError, isUnconfirmed, reloadIfUnconfirmed } = manage;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const now = useNow();
  const { id, title, dueAt, assignedAt, questionCount, learnersWithAttempts } = assignment;
  const isDraft = assignedAt === null;
  const link = homeworkLink(course.id, id);

  const assignmentQuery = useAssignment(id);
  const query = useAssignmentResults(isDraft ? undefined : id);
  const results = shownData(query);
  // When someone becomes overdue.
  useReloadAt(query, results?.learners.filter(({ status }) => status === 'Waiting').map((l) => Date.parse(l.dueAt) + GRACE_MS) ?? []);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const hasQuestions = Boolean(results && results.submittedLearners > 0);
  const questions = useClassQuestions(results, hasQuestions, titleRef);
  const [extended, setExtended] = useState<ExtendedLearner | null>(null);
  const learnersRef = useRef<HTMLHeadingElement>(null);
  /** The button that opened the dialog is about to go: that learner moves into the list. */
  const movesUp = useRef(false);

  const mutationKey = ['change-assignment', course.id];
  const ifFree = (action: () => void) => {
    if (queryClient.isMutating({ mutationKey }) === 0) action();
  };
  const assign = useMutation({
    mutationKey,
    mutationFn: () => apiClient.assignAssignment(id),
    onSuccess: () => {
      showSuccess(`Đã giao bài "${title}".`);
      return refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không giao được bài.'),
  });
  const withdraw = useMutation({
    mutationKey,
    mutationFn: () => apiClient.deleteAssignment(id),
    onSuccess: () => {
      showSuccess(isDraft ? 'Đã xóa bản nháp.' : `Đã thu hồi bài "${title}".`);
      navigate(`/manage/courses/${course.id}/exercises`, { replace: true, state: KEEP_FEEDBACK });
      void refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thu hồi được bài.'),
  });
  const isLocked = assign.isPending || withdraw.isPending || isUnconfirmed(assignmentQuery);

  const openEditor = () => {
    const question = `Đã có ${learnersWithAttempts} người nộp bài. Điểm đã chấm giữ nguyên, nhưng câu bị sửa sẽ không khớp với bài họ đã làm, và ai đang làm dở phải tải lại đề. Vẫn sửa đề?`;
    if (learnersWithAttempts > 0 && !window.confirm(question)) return;
    navigate(homeworkQuizLink(course.id, id));
  };

  const left = Date.parse(dueAt) - now;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 ref={titleRef} tabIndex={-1} className="break-words text-xl font-bold text-ink">
            {title}
          </h2>
          <p className="text-sm font-semibold text-ink">
            Hạn nộp: {formatDue(dueAt)} ({left > 0 ? `còn ${durationText(left)}` : 'đã qua hạn'})
          </p>
          <p className="text-sm text-ink-soft">
            {questionCount > 0 ? `${questionCount} câu` : 'Chưa có đề'} · {assignment.isForWholeClass ? 'Cả lớp' : 'Một số người'}
            {!isDraft && results && results.submittedLearners > 0 && ' · Điểm tính theo lần làm gần nhất của mỗi người'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`${link}/edit`} className={buttonClass('outline', 'md', 'h-11 md:h-9')}>
            <Pencil aria-hidden="true" className="h-4 w-4" /> Sửa
          </Link>
          <Button
            variant={isDraft && questionCount === 0 ? 'primary' : 'outline'}
            className="h-11 md:h-9"
            onClick={openEditor}
          >
            {questionCount > 0 ? 'Sửa đề' : 'Soạn đề'}
          </Button>
          {questionCount > 0 && (
            <Link
              to={homeworkPrintLink(course.id, id)}
              state={{ openedFromPage: true }}
              className={buttonClass('outline', 'md', 'h-11 md:h-9')}
            >
              <Printer aria-hidden="true" className="h-4 w-4" /> In đề
            </Link>
          )}
          <Button
            variant="ghost"
            className="h-11 text-danger hover:text-danger md:h-9"
            disabled={isLocked}
            onClick={() => ifFree(() => window.confirm(withdrawQuestion(assignment)) && withdraw.mutate())}
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" /> {isDraft ? 'Xóa bản nháp' : 'Thu hồi'}
          </Button>
        </div>
      </div>

      {course.status === 'Draft' && (
        <StatusText tone="warning">Khóa đang là bản nháp: học viên chưa thấy bài tập cho tới khi khóa được xuất bản.</StatusText>
      )}
      {isDraft && (
        <section aria-label="Bài chưa giao" className="space-y-3 rounded-xl border border-line-strong bg-raised p-4">
          <p className="text-sm text-ink">
            <strong>Bản nháp.</strong> Học viên chưa thấy bài này.{' '}
            {questionCount === 0
              ? 'Soạn đề xong mới giao được.'
              : left <= 0
                ? 'Hạn nộp đã qua, hãy bấm "Sửa" để chọn hạn mới rồi giao.'
                : 'Đề đã có, bấm "Giao bài" để học viên thấy bài.'}
          </p>
          <Button
            size="lg"
            disabled={isLocked || questionCount === 0 || left <= 0}
            onClick={() => ifFree(() => assign.mutate())}
          >
            <Send aria-hidden="true" className="h-4 w-4" /> {assign.isPending ? 'Đang giao...' : 'Giao bài'}
          </Button>
        </section>
      )}

      {!isDraft && (
        <QueryStatus
          query={query}
          loading="Đang tải kết quả của bài..."
          fallback="Không tải được kết quả của bài."
          notFound="Bài tập này không còn, có thể đã được thu hồi."
        />
      )}
      {results && (
        <>
          {questions.goneNotice}
          <ResultTiles
            tiles={tilesOf(results)}
            questions={results.questions}
            hasAttempts={hasQuestions}
            onOpen={(questionId) => questions.open(questionId, true)}
          />
          <Learners results={results} assignment={assignment} courseId={course.id} headingRef={learnersRef} onExtend={setExtended} />
          {questions.section}
        </>
      )}
      {extended && (
        <ExtendDueDialog
          assignment={assignment}
          learner={extended}
          onClose={() => setExtended(null)}
          onSaved={(message) => {
            movesUp.current = extended.status === undefined;
            setExtended(null);
            showSuccess(message);
            void refreshAll();
          }}
          onLost={reloadIfUnconfirmed}
          getReturnFocus={() => {
            const next = movesUp.current ? learnersRef.current : null;
            movesUp.current = false;
            return next;
          }}
        />
      )}
    </>
  );
}

export function AssignmentResultsPage() {
  const assignmentId = useParams().assignmentId!;
  const { course } = useManagedCourse();
  const query = useAssignment(assignmentId);
  const assignment = shownData(query);
  return (
    <div className="w-full max-w-7xl space-y-6 px-4 py-4 sm:px-6">
      <Link to={`/manage/courses/${course.id}/exercises`} className={buttonClass('ghost', 'md', '-ml-3 h-11 px-3 md:h-9')}>
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Mọi bài tập
      </Link>
      <QueryStatus
        query={query}
        loading="Đang tải bài tập..."
        fallback="Không tải được bài tập."
        notFound="Bài tập này không còn, có thể đã được thu hồi."
      />
      {assignment && <Tracking key={assignment.id} assignment={assignment} />}
    </div>
  );
}
