/**
 * Không gian làm bài tập & chấm code tự động (F3, F4, F5, F6 + mở rộng P2: F14, F15, F16):
 * - Cột trái: Tabs chuyển đổi giữa Đề bài Markdown + Sample Tests, Lời giải mở sau khi AC (F15) và Thảo luận (F14).
 * - Cột phải: Monaco Editor (C++17 / Python 3.12 / Java 21) tự động lưu nháp + nút Gợi ý AI không lộ code (F16).
 * - Luồng Run (`POST /api/run`) & Submit (`POST /api/submissions` + polling `GET /api/submissions/{id}` mỗi 1 giây).
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Code2,
  Cpu,
  FileText,
  History,
  Lightbulb,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient, getUserErrorMessage, isMockMode, isP2Enabled } from '@/api/client';
import { STARTER_CODE } from '@/api/seedData';
import { useAuth } from '@/context/AuthContext';
import { CodeEditor } from '@/components/CodeEditor';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { RunOutputDiff } from '@/components/RunOutputDiff';
import {
  Button,
  Card,
  ClipboardButton,
  DifficultyBadge,
  RoleBadge,
  Select,
  Textarea,
  VerdictBadge,
} from '@/components/ui/primitives';
import { cn, formatDateTime } from '@/lib/utils';
import type { ProgrammingLanguage } from '@/types/api';

const LANG_OPTIONS: Array<{ value: ProgrammingLanguage; label: string; monaco: string }> = [
  { value: 'c', label: 'C17 (GCC 14)', monaco: 'c' },
  { value: 'cpp', label: 'C++17 (GCC 14)', monaco: 'cpp' },
  { value: 'python', label: 'Python 3.12', monaco: 'python' },
  { value: 'java', label: 'Java 21 (Temurin)', monaco: 'java' },
];
const SUBMISSION_WAIT_MS = 60_000;
const HSG_ANTI_COPY_COURSE_SLUG = 'luyen-thi-hsg-tin-hoc';

export function ProblemDetailPage() {
  const { code = '' } = useParams();
  const [searchParams] = useSearchParams();
  const lessonParam = searchParams.get('lesson');

  return <ProblemWorkspace key={JSON.stringify([code, lessonParam])} code={code} lessonParam={lessonParam} />;
}

function ProblemWorkspace({ code, lessonParam }: { code: string; lessonParam: string | null }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const p2Enabled = isP2Enabled();

  const [leftTab, setLeftTab] = useState<'statement' | 'editorial' | 'discussion'>('statement');
  const [selectedLanguage, setLanguage] = useState<ProgrammingLanguage | null>(null);
  const [sourceCode, setSourceCode] = useState<string>(STARTER_CODE.cpp);
  const [customInput, setCustomInput] = useState<string>('');
  const [consoleTab, setConsoleTab] = useState<'run' | 'verdict'>('run');
  const [activeSubmissionId, setActiveSubmissionId] = useState<string | null>(null);
  const [submissionWaitExpired, setSubmissionWaitExpired] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editorExpanded, setEditorExpanded] = useState<boolean>(false);
  const [showSampleCode, setShowSampleCode] = useState<boolean>(false);
  const [antiCopyNotice, setAntiCopyNotice] = useState<string | null>(null);

  // P2 State: Discussion & AI Hint
  const [newComment, setNewComment] = useState<string>('');
  const [aiHintMarkdown, setAiHintMarkdown] = useState<string | null>(null);

  const { data: problem, isLoading, error } = useQuery({
    queryKey: ['problem', code, lessonParam],
    queryFn: () => apiClient.getProblemByCode(code, lessonParam),
    enabled: Boolean(code),
  });

  // Load saved code draft per problem + language
  const language = selectedLanguage ?? (problem?.tags.includes('C17') ? 'c' : 'cpp');
  useEffect(() => {
    if (!code) return;
    const draftKey = `codeforge_draft_${code.toUpperCase()}_${language}`;
    const saved = localStorage.getItem(draftKey);
    if (saved !== null) {
      setSourceCode(saved);
    } else {
      setSourceCode(STARTER_CODE[language]);
    }
  }, [code, language]);

  // Populate first sample test into Run input
  const sampleInput = problem?.sampleTestCases?.[0]?.input ?? '';
  useEffect(() => {
    setCustomInput(sampleInput);
  }, [sampleInput]);

  const handleCodeChange = (val?: string) => {
    const next = val ?? '';
    setSourceCode(next);
    if (code) {
      localStorage.setItem(`codeforge_draft_${code.toUpperCase()}_${language}`, next);
    }
  };

  // Poll submission every 1 second until Status === 'Done' (F6)
  const {
    data: submissionDetail,
    error: submissionError,
    isFetching: isFetchingSubmission,
    refetch: refreshSubmission,
  } = useQuery({
    queryKey: ['submission', activeSubmissionId],
    queryFn: () => apiClient.getSubmissionById(activeSubmissionId!),
    enabled: Boolean(activeSubmissionId),
    refetchInterval: (query) => {
      const { data, status } = query.state;
      return !submissionWaitExpired && status === 'success' && data?.status !== 'Done' ? 1000 : false;
    },
  });

  const submissionDone = submissionDetail?.status === 'Done';
  useEffect(() => {
    if (!activeSubmissionId || submissionDone || submissionError || submissionWaitExpired) return;
    const timeout = window.setTimeout(() => setSubmissionWaitExpired(true), SUBMISSION_WAIT_MS);
    return () => window.clearTimeout(timeout);
  }, [activeSubmissionId, submissionDone, submissionError, submissionWaitExpired]);

  useEffect(() => {
    if (submissionDetail?.status === 'Done') {
      queryClient.invalidateQueries({ queryKey: ['problem', code] });
      queryClient.invalidateQueries({ queryKey: ['problems'] });
      queryClient.invalidateQueries({ queryKey: ['courses'] });
      queryClient.invalidateQueries({ queryKey: ['course'] });
      queryClient.invalidateQueries({ queryKey: ['lesson'] });
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      queryClient.invalidateQueries({ queryKey: ['submissions'] });
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
      queryClient.invalidateQueries({ queryKey: ['problem-editorial', code] });
    }
  }, [submissionDetail?.status, code, queryClient]);

  const canUnlockEditorial = Boolean(
    user &&
      problem &&
      (problem.isSolved ||
        user.role === 'Admin' ||
        user.id === problem.ownerId ||
        (submissionDetail?.status === 'Done' && submissionDetail?.verdict === 'AC'))
  );

  // P2 Queries: Editorial (F15) & Comments (F14)
  const {
    data: editorialData,
    isLoading: editorialLoading,
    error: editorialError,
  } = useQuery({
    queryKey: ['problem-editorial', code],
    queryFn: () => apiClient.getProblemEditorial(code),
    enabled: Boolean(p2Enabled && leftTab === 'editorial' && canUnlockEditorial && code),
    retry: false,
  });

  const {
    data: comments = [],
    isLoading: commentsLoading,
    error: commentsError,
  } = useQuery({
    queryKey: ['problem-comments', code],
    queryFn: () => apiClient.getProblemComments(code),
    enabled: Boolean(p2Enabled && leftTab === 'discussion' && code),
  });

  const addCommentMutation = useMutation({
    mutationFn: () => apiClient.createProblemComment(code, newComment),
    onSuccess: () => {
      setNewComment('');
      queryClient.invalidateQueries({ queryKey: ['problem-comments', code] });
      queryClient.invalidateQueries({ queryKey: ['problem', code] });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể gửi bình luận.');
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => apiClient.deleteProblemComment(commentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['problem-comments', code] });
      queryClient.invalidateQueries({ queryKey: ['problem', code] });
    },
  });

  const aiHintMutation = useMutation({
    mutationFn: () =>
      apiClient.getProblemAiHint(code, {
        language,
        sourceCode,
      }),
    onSuccess: (res) => {
      setAiHintMarkdown(res.hintMarkdown);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể lấy gợi ý AI.');
    },
  });

  const runMutation = useMutation({
    mutationFn: (input: string) =>
      apiClient.runCode({
        language,
        sourceCode,
        input,
        problemCode: problem?.code,
      }),
    onMutate: () => {
      setActionError(null);
      setConsoleTab('run');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Lỗi khi chạy thử code.');
    },
  });

  const submitMutation = useMutation({
    mutationFn: (problemId: string) =>
      apiClient.createSubmission({
        problemId,
        language,
        sourceCode,
      }),
    onMutate: () => {
      setActionError(null);
      setConsoleTab('verdict');
    },
    onSuccess: (res) => {
      setSubmissionWaitExpired(false);
      setActiveSubmissionId(res.id);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Lỗi khi nộp bài.');
    },
  });

  const ensureLoggedIn = (): boolean => {
    if (!user) {
      navigate('/login', {
        state: { from: `/problems/${code}${lessonParam ? `?lesson=${lessonParam}` : ''}` },
      });
      return false;
    }
    return true;
  };

  const isJudging =
    submitMutation.isPending ||
    (Boolean(activeSubmissionId) && !submissionError && !submissionWaitExpired && !submissionDone);
  const actionsBusy = runMutation.isPending || isJudging || isFetchingSubmission;

  const handleRun = () => {
    if (problem && !actionsBusy && ensureLoggedIn()) runMutation.mutate(customInput);
  };

  const handleSubmit = () => {
    if (problem && !actionsBusy && ensureLoggedIn()) submitMutation.mutate(problem.id);
  };

  // Keyboard shortcuts use the same guards as the toolbar buttons.
  useEffect(() => {
    if (!problem) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.repeat) {
        e.preventDefault();
        if (e.shiftKey) handleSubmit();
        else handleRun();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-slate-500">Đang tải đề bài...</div>;
  }

  if (error || !problem) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Không mở được bài tập</h2>
        <p className="text-sm text-slate-500">
          {error instanceof Error ? error.message : 'Bài tập không tồn tại.'}
        </p>
        <Link to="/problems">
          <Button variant="outline">Quay lại kho bài tập</Button>
        </Link>
      </div>
    );
  }

  const monacoLang = LANG_OPTIONS.find((l) => l.value === language)?.monaco ?? 'cpp';
  const runResult = runMutation.data;
  const sampleSplit = problem.statementMarkdown.split(/\r?\n(?=## Code mẫu\b)/);
  const mainStatementMarkdown = sampleSplit[0];
  const sampleCodeMarkdown = sampleSplit.length > 1 ? sampleSplit.slice(1).join('\n') : '';

  const ctx = problem.linkedLessonContext;
  const isHsgCourseProblem =
    ctx?.courseSlug === HSG_ANTI_COPY_COURSE_SLUG || problem.tags.includes('HSG Tin học');
  const isAntiCopyEnabled = Boolean(isHsgCourseProblem && user?.role === 'Learner');
  const isProblemOrLessonDone =
    problem.isSolved ||
    Boolean(ctx?.isLessonCompleted) ||
    (submissionDetail?.status === 'Done' && submissionDetail?.verdict === 'AC');

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-6 py-4 space-y-3">
      {/* Course Learning Context Bar (Seamless Lesson <-> Problem <-> Next Lesson Navigation) */}
      {ctx && (
        <Card className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-indigo-50/60 dark:bg-slate-900 border-indigo-200/80 dark:border-slate-800">
          <div className="min-w-0 flex flex-wrap items-center gap-2 break-words text-xs">
            <Link
              to={`/courses/${ctx.courseSlug}`}
              className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {ctx.courseTitle}
            </Link>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <Link
              to={`/lessons/${ctx.lessonId}`}
              className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay về {ctx.lessonTitle} ({ctx.lessonPosition}/{ctx.totalCourseLessons})
            </Link>
          </div>

          <div className="min-w-0 max-w-full flex flex-wrap items-center gap-2">
            {ctx.prevLessonId && (
              <Link to={`/lessons/${ctx.prevLessonId}`}>
                <Button variant="ghost" size="sm" title={`Bài trước: ${ctx.prevLessonTitle}`}>
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Bài trước
                </Button>
              </Link>
            )}

            <Link to={`/lessons/${ctx.lessonId}`}>
              <Button variant="outline" size="sm">
                Đọc lại lý thuyết
              </Button>
            </Link>

            {ctx.nextLessonId ? (
              isProblemOrLessonDone ? (
                <Link to={`/lessons/${ctx.nextLessonId}`}>
                  <Button variant="success" size="sm" className="h-auto min-h-8 py-1 text-left">
                    Tiếp tục: {ctx.nextLessonTitle}
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </Button>
                </Link>
              ) : (
                <span className="hidden xl:inline-flex items-center px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-800 text-[11px] text-slate-500 border border-slate-200 dark:border-slate-700">
                  Nộp đạt <b>&nbsp;AC&nbsp;</b> để mở tiếp: {ctx.nextLessonTitle}
                </span>
              )
            ) : (
              isProblemOrLessonDone && (
                <Link to={`/courses/${ctx.courseSlug}`}>
                  <Button variant="success" size="sm">
                    <Sparkles className="w-3.5 h-3.5" />
                    Tổng kết khóa học
                  </Button>
                </Link>
              )
            )}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* LEFT PANE: Problem Statement, Editorial (F15) & Discussion (F14) */}
        {!editorExpanded && (
          <Card className="min-w-0 space-y-5 p-5 sm:p-6 lg:col-span-5 lg:max-h-[calc(100vh-8.5rem)] lg:overflow-y-auto">
            <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link
                    to="/problems"
                    className="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    ← Kho bài tập
                  </Link>
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300">
                    #{problem.code}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {(problem.isSolved || isProblemOrLessonDone) && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" /> Đã giải (AC)
                    </span>
                  )}
                  <DifficultyBadge difficulty={problem.difficulty} />
                </div>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">{problem.title}</h1>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="w-3.5 h-3.5 text-indigo-500" />
                  Giới hạn thời gian: <b>{problem.timeLimitMs} ms</b>
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Cpu className="w-3.5 h-3.5 text-emerald-500" />
                  Bộ nhớ: <b>{Math.round(problem.memoryLimitKb / 1024)} MB</b>
                </span>
                {user && (
                  <Link
                    to={`/submissions?problem=${problem.code}`}
                    className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium hover:underline"
                  >
                    <History className="w-3.5 h-3.5" /> Lịch sử nộp bài này
                  </Link>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {problem.tags.map((tg) => (
                  <span
                    key={tg}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs"
                  >
                    {tg}
                  </span>
                ))}
              </div>

              {/* P2 Tabs: Statement | Editorial (after AC) | Discussion */}
              {p2Enabled && (
                <div className="pt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLeftTab('statement')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      leftTab === 'statement'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Đề bài
                  </button>

                  <button
                    type="button"
                    onClick={() => setLeftTab('editorial')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      leftTab === 'editorial'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {canUnlockEditorial ? (
                      <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    Lời giải
                  </button>

                  <button
                    type="button"
                    onClick={() => setLeftTab('discussion')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      leftTab === 'discussion'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Thảo luận{comments.length > 0 ? ` (${comments.length})` : ''}
                  </button>
                </div>
              )}
            </div>

            {/* TAB CONTENT 1: STATEMENT */}
            {leftTab === 'statement' && (
              <>
                <MarkdownRenderer content={mainStatementMarkdown} />

                {sampleCodeMarkdown && (
                  <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/70 bg-indigo-50/40 dark:bg-indigo-950/20 overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={showSampleCode}
                      onClick={() => setShowSampleCode((v) => !v)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/60 dark:hover:bg-indigo-950/40 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Code2 className="w-4 h-4 shrink-0" />
                        {showSampleCode ? 'Ẩn code mẫu tham khảo' : 'Xem code mẫu tham khảo & giải thích chi tiết'}
                      </span>
                      {showSampleCode ? (
                        <ChevronUp className="w-4 h-4 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      )}
                    </button>
                    {!showSampleCode ? (
                      <p className="px-4 pb-3 text-[11px] text-slate-500 dark:text-slate-400">
                        {isAntiCopyEnabled
                          ? 'Chế độ luyện thi HSG: đã khóa sao chép code mẫu để rèn kỹ năng tự viết code.'
                          : 'Nên tự làm theo phần hướng dẫn ở trên trước; bấm để xem code mẫu và giải thích từng dòng khi cần đối chiếu.'}
                      </p>
                    ) : (
                      <div
                        className={cn(
                          'px-4 pb-4 pt-2 border-t border-indigo-200/70 dark:border-indigo-900/60 bg-white/80 dark:bg-slate-950/40',
                          isAntiCopyEnabled && 'select-none'
                        )}
                        onCopy={(e) => {
                          if (!isAntiCopyEnabled) return;
                          e.preventDefault();
                          setAntiCopyNotice(
                            'Khóa Luyện thi HSG không cho phép sao chép code mẫu tham khảo. Hãy đọc hiểu và tự gõ lại code!'
                          );
                        }}
                        onCut={(e) => {
                          if (isAntiCopyEnabled) e.preventDefault();
                        }}
                        onContextMenu={(e) => {
                          if (isAntiCopyEnabled) e.preventDefault();
                        }}
                        onDragStart={(e) => {
                          if (isAntiCopyEnabled) e.preventDefault();
                        }}
                      >
                        {isAntiCopyEnabled && (
                          <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                            <span>Chế độ luyện thi HSG: chỉ xem để hiểu thuật toán, đã khóa sao chép code mẫu.</span>
                          </div>
                        )}
                        <MarkdownRenderer content={sampleCodeMarkdown} disableCodeCopy={isAntiCopyEnabled} />
                      </div>
                    )}
                  </div>
                )}

                {problem.sampleTestCases.length > 0 && (
                  <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Ví dụ mẫu (Sample Tests)
                    </h3>
                    {problem.sampleTestCases.map((tc, index) => (
                      <div
                        key={tc.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Ví dụ #{index + 1}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCustomInput(tc.input);
                                setConsoleTab('run');
                              }}
                              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              Đưa vào Run Input
                            </button>
                            <ClipboardButton
                              text={tc.input}
                              title="Sao chép dữ liệu mẫu"
                              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            />
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          <div>
                            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1">Input</div>
                            <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto min-h-[42px]">
                              {tc.input || '(Trống)'}
                            </pre>
                          </div>
                          <div>
                            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1">Output</div>
                            <pre className="p-2.5 rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs overflow-x-auto min-h-[42px]">
                              {tc.expectedOutput}
                            </pre>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* TAB CONTENT 2: EDITORIAL AFTER AC (F15) */}
            {leftTab === 'editorial' && (
              <div className="space-y-4">
                {!user ? (
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-center space-y-3">
                    <Lock className="w-8 h-8 text-slate-400 mx-auto" />
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      Đăng nhập và giải đúng bài tập để mở khóa Lời giải
                    </div>
                    <Button size="sm" onClick={() => ensureLoggedIn()}>
                      Đăng nhập ngay
                    </Button>
                  </div>
                ) : !canUnlockEditorial ? (
                  <div className="p-6 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 text-center space-y-2.5">
                    <Lock className="w-8 h-8 text-amber-500 mx-auto" />
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      Lời giải (Editorial) chỉ mở sau khi bạn đạt AC
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                      Hãy tự thử sức viết code và nộp bài đạt <b>AC</b> để mở khóa phân tích thuật toán của Tác giả.
                      Nếu đang bí hướng đi, bạn có thể bấm nút <b>Gợi ý AI</b> trên thanh công cụ!
                    </p>
                  </div>
                ) : editorialLoading ? (
                  <div className="py-10 text-center text-xs text-slate-500">Đang tải lời giải chi tiết...</div>
                ) : editorialError ? (
                  <p role="alert" className="py-6 text-center text-xs text-rose-700 dark:text-rose-300">
                    {getUserErrorMessage(
                      editorialError,
                      'Không tải được lời giải chi tiết.',
                      'API lời giải chi tiết (Editorial) chưa được kích hoạt trên Backend.'
                    )}
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Đã mở khóa lời giải của Tác giả
                    </div>
                    <MarkdownRenderer content={editorialData?.editorialMarkdown || ''} />
                  </div>
                )}
              </div>
            )}

            {/* TAB CONTENT 3: DISCUSSION (F14) */}
            {leftTab === 'discussion' && (
              <div className="space-y-4">
                {user ? (
                  <form
                    onSubmit={(e: React.FormEvent) => {
                      e.preventDefault();
                      if (newComment.trim()) addCommentMutation.mutate();
                    }}
                    className="space-y-2"
                  >
                    <Textarea
                      rows={3}
                      placeholder="Đặt câu hỏi về đề bài, trường hợp biên hoặc chia sẻ độ phức tạp (không đăng nguyên code lời giải)..."
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                    />
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!newComment.trim() || addCommentMutation.isPending}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {addCommentMutation.isPending ? 'Đang gửi...' : 'Gửi bình luận'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Đăng nhập để tham gia thảo luận bài tập</span>
                    <Button size="sm" variant="outline" onClick={() => ensureLoggedIn()}>
                      Đăng nhập
                    </Button>
                  </div>
                )}

                {commentsLoading ? (
                  <div className="py-8 text-center text-xs text-slate-500">Đang tải thảo luận...</div>
                ) : commentsError ? (
                  <p role="alert" className="py-6 text-center text-xs text-rose-700 dark:text-rose-300">
                    {getUserErrorMessage(
                      commentsError,
                      'Không tải được bình luận.',
                      'API thảo luận bài tập chưa được kích hoạt trên Backend.'
                    )}
                  </p>
                ) : comments.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Chưa có bình luận nào cho bài tập này. Hãy là người đầu tiên trao đổi!
                  </div>
                ) : (
                  <div className="space-y-3">
                    {comments.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {c.userDisplayName}
                            </span>
                            <RoleBadge role={c.userRole} />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400">{formatDateTime(c.createdAt)}</span>
                            {c.canDelete && (
                              <button
                                type="button"
                                onClick={() => deleteCommentMutation.mutate(c.id)}
                                title="Xóa bình luận"
                                className="text-slate-400 hover:text-rose-600 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">
                          {c.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        )}

        {/* RIGHT PANE: AI Hint + Monaco Editor + Run / Submit Console */}
        <div className={cn('min-w-0 space-y-3', editorExpanded ? 'lg:col-span-12' : 'lg:col-span-7')}>
          {/* AI Hint Panel (F16) */}
          {p2Enabled && aiHintMarkdown && (
            <Card className="p-4 border-indigo-300 dark:border-indigo-800 bg-gradient-to-br from-indigo-50/90 to-white dark:from-indigo-950/40 dark:to-slate-900 relative">
              <button
                type="button"
                onClick={() => setAiHintMarkdown(null)}
                aria-label="Đóng gợi ý AI"
                className="absolute right-3 top-3 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
              <MarkdownRenderer content={aiHintMarkdown} className="text-xs sm:text-sm pr-6" />
            </Card>
          )}

          <Card className="overflow-hidden border-slate-300 dark:border-slate-800">
            {/* Editor Toolbar */}
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={language}
                  disabled={runMutation.isPending}
                  onChange={(e) => {
                    setLanguage(e.target.value as ProgrammingLanguage);
                    runMutation.reset();
                  }}
                  className="w-48 h-8 text-xs bg-slate-800 border-slate-700 text-slate-100"
                >
                  {LANG_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>

                <button
                  type="button"
                  onClick={() => handleCodeChange(STARTER_CODE[language])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs text-slate-300 hover:bg-slate-800"
                  title="Khôi phục code mẫu mặc định"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Code mẫu
                </button>

                {p2Enabled && (
                  <button
                    type="button"
                    disabled={aiHintMutation.isPending}
                    onClick={() => {
                      if (ensureLoggedIn()) aiHintMutation.mutate();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-600/30 transition-colors"
                    title="Gợi ý hướng giải bằng AI (chỉ gợi ý tư duy, không đưa code)"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    {aiHintMutation.isPending ? 'Đang phân tích...' : 'Gợi ý AI'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setEditorExpanded((v) => !v)}
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs text-slate-300 hover:bg-slate-800"
                  title={editorExpanded ? 'Hiện lại khung đề bài' : 'Mở rộng toàn màn hình khung code'}
                >
                  {editorExpanded ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" /> Hiện đề bài
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" /> Mở rộng
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  title="Phím tắt: Ctrl + Enter"
                  disabled={actionsBusy}
                  onClick={handleRun}
                  className="bg-slate-800 text-slate-100 hover:bg-slate-700"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  {runMutation.isPending ? 'Đang chạy...' : 'Chạy thử (Run)'}
                </Button>

                <Button
                  variant="success"
                  size="sm"
                  title="Phím tắt: Ctrl + Shift + Enter"
                  disabled={actionsBusy}
                  onClick={handleSubmit}
                >
                  <Send className="w-3.5 h-3.5" />
                  {isJudging ? 'Đang chấm...' : 'Nộp bài (Submit)'}
                </Button>
              </div>
            </div>

            {/* Monaco Editor (Always Dark IDE Style, 100% Offline Ready) */}
            {antiCopyNotice && (
              <div
                role="alert"
                className="px-4 py-2 bg-amber-950/90 border-b border-amber-700/70 text-amber-200 text-xs flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
                  {antiCopyNotice}
                </span>
                <button
                  type="button"
                  onClick={() => setAntiCopyNotice(null)}
                  aria-label="Đóng cảnh báo chống sao chép"
                  className="p-0.5 rounded hover:bg-amber-900/70 text-amber-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="h-[390px] bg-[#1e1e1e]">
              <CodeEditor
                language={monacoLang}
                value={sourceCode}
                onChange={handleCodeChange}
                fontSize={14}
                disablePaste={isAntiCopyEnabled}
                onBlockedPaste={() =>
                  setAntiCopyNotice(
                    'Khóa Luyện thi HSG không cho phép dán (Paste) hoặc kéo thả code vào trình soạn thảo. Hãy tự gõ lại lời giải theo cách hiểu của bạn!'
                  )
                }
              />
            </div>

            <div className="px-4 py-1.5 bg-slate-950 border-t border-slate-800 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
              {isMockMode() ? (
                <span>
                  Mẹo kiểm thử Mock Judge: thêm chú thích{' '}
                  <code className="text-amber-300">// @verdict:WA</code> (hoặc{' '}
                  <code className="text-amber-300">TLE</code>, <code className="text-amber-300">MLE</code>,{' '}
                  <code className="text-amber-300">RE</code>, <code className="text-amber-300">CE</code>) để mô phỏng mọi
                  trạng thái!
                </span>
              ) : isAntiCopyEnabled ? (
                <span className="text-amber-300/90">
                  Chế độ luyện thi HSG: đã bật chống sao chép/dán &amp; kiểm tra trùng code mẫu.
                </span>
              ) : (
                <span>Code tự động lưu nháp trên trình duyệt theo từng bài tập &amp; ngôn ngữ.</span>
              )}
              <span className="hidden sm:inline font-mono text-slate-500">
                Ctrl+Enter: Run · Ctrl+Shift+Enter: Submit
              </span>
            </div>
          </Card>

          {/* Console Output / Judging Verdict */}
          <Card className="overflow-hidden">
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConsoleTab('run')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  consoleTab === 'run'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                Chạy thử với Input tùy chọn
              </button>
              <button
                type="button"
                onClick={() => setConsoleTab('verdict')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  consoleTab === 'verdict'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Kết quả chấm bộ Test ẩn
                {submissionDetail && (
                  <span className="ml-1 px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-950 text-[10px]">
                    {submissionDetail.status === 'Done'
                      ? submissionDetail.verdict
                      : submissionDetail.status}
                  </span>
                )}
              </button>
            </div>

            <div className="p-4 space-y-4">
              {actionError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                  {actionError}
                </div>
              )}

              {consoleTab === 'run' ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                      Dữ liệu đầu vào (Custom Stdin)
                    </label>
                    <Textarea
                      rows={5}
                      className="font-mono text-xs"
                      placeholder="Nhập input chạy thử tại đây..."
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Kết quả chạy thử (Stdout / Compiler)
                      </span>
                      {runResult && (
                        <span className="text-[11px] font-mono text-slate-500">
                          {runResult.timeMs} ms · {runResult.memoryKb} KB
                        </span>
                      )}
                    </div>

                    {runMutation.isPending ? (
                      <div className="h-[116px] rounded-lg bg-slate-900 text-slate-300 p-3 text-xs font-mono flex items-center justify-center">
                        Đang khởi tạo container chạy thử...
                      </div>
                    ) : !runResult ? (
                      <div className="h-[116px] rounded-lg bg-slate-100 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-800 p-3 text-xs text-slate-400 flex items-center justify-center">
                        Bấm "Chạy thử (Run)" để kiểm tra output với input bên trái.
                      </div>
                    ) : (
                      <RunOutputDiff
                        customInput={runMutation.variables ?? ''}
                        runResult={runResult}
                        sampleTestCases={problem.sampleTestCases}
                      />
                    )}
                  </div>
                </div>
              ) : submitMutation.isPending ? (
                <div className="py-8 text-center text-xs text-slate-500" role="status">
                  Đang gửi bài nộp...
                </div>
              ) : !activeSubmissionId ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Chưa có lượt nộp bài nào trong phiên này. Bấm <b>Nộp bài (Submit)</b> để chấm toàn bộ test ẩn!
                </div>
              ) : submissionError || (submissionWaitExpired && !submissionDone) ? (
                <div role="alert" className="space-y-2 text-sm text-rose-700 dark:text-rose-300">
                  <p>
                    {submissionWaitExpired
                      ? 'Hệ thống chấm đang bận. Bài đã được gửi.'
                      : 'Bài đã được gửi, nhưng chưa lấy được kết quả chấm.'}
                  </p>
                  {submissionError && <p className="text-xs">{submissionError.message}</p>}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isFetchingSubmission}
                    onClick={() => {
                      setSubmissionWaitExpired(false);
                      void refreshSubmission();
                    }}
                  >
                    {isFetchingSubmission ? 'Đang kiểm tra...' : 'Kiểm tra lại kết quả'}
                  </Button>
                </div>
              ) : !submissionDetail ? (
                <div className="py-8 text-center text-xs text-slate-500" role="status">
                  Đang lấy trạng thái bài nộp...
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-3">
                      <VerdictBadge
                        status={submissionDetail.status}
                        verdict={submissionDetail.verdict}
                      />
                      {submissionDetail.status === 'Done' && (
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Đạt {submissionDetail.passedCount}/{submissionDetail.totalCount} test cases
                        </span>
                      )}
                    </div>

                    {submissionDetail.status === 'Done' && (
                      <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-500">
                        {p2Enabled && submissionDetail.verdict === 'AC' && (
                          <button
                            type="button"
                            onClick={() => setLeftTab('editorial')}
                            className="font-sans font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Xem lời giải mẫu →
                          </button>
                        )}
                        <span>
                          Max Time: <b>{submissionDetail.maxTimeMs} ms</b> · Max RAM:{' '}
                          <b>{submissionDetail.maxMemoryKb} KB</b>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Post-AC Next Lesson Banner inside Course Flow */}
                  {submissionDetail.status === 'Done' && submissionDetail.verdict === 'AC' && ctx && (
                    <div className="p-4 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          Chúc mừng! Bạn đã hoàn thành "{ctx.lessonTitle}"
                        </div>
                        <p className="text-xs text-emerald-700/90 dark:text-emerald-400">
                          {ctx.nextLessonTitle
                            ? `Bài tiếp theo "${ctx.nextLessonTitle}" đã sẵn sàng để học!`
                            : 'Bạn đã hoàn thành bài học cuối cùng trong lộ trình này!'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link to={`/lessons/${ctx.lessonId}`}>
                          <Button variant="outline" size="sm">
                            <ArrowLeft className="w-3.5 h-3.5" />
                            Quay về bài học
                          </Button>
                        </Link>
                        {ctx.nextLessonId ? (
                          <Link to={`/lessons/${ctx.nextLessonId}`}>
                            <Button variant="success" size="sm">
                              Học bài tiếp theo
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Button>
                          </Link>
                        ) : (
                          <Link to={`/courses/${ctx.courseSlug}`}>
                            <Button variant="success" size="sm">
                              Về trang khóa học
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  )}

                  {submissionDetail.compileOutput && (
                    <div>
                      <div className="text-xs font-semibold text-rose-600 mb-1">Thông báo lỗi biên dịch (CE):</div>
                      <pre className="p-3 rounded-xl bg-slate-900 text-rose-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                        {submissionDetail.compileOutput}
                      </pre>
                    </div>
                  )}

                  {submissionDetail.testResults.length > 0 && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                      {submissionDetail.testResults.map((tr) => (
                        <div
                          key={tr.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-slate-900"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              Test #{tr.orderIndex}{' '}
                              {tr.isSample && (
                                <span className="text-[10px] font-normal text-slate-400">(Sample)</span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {tr.timeMs}ms · {tr.memoryKb}KB
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${
                              tr.verdict === 'AC'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {tr.verdict}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
