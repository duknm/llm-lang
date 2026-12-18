/**
 * Khu quản lý nội dung dùng chung cho Tác giả (Author) và Quản trị viên (Admin) (F10, F18, F19):
 * - Author chỉ nhìn thấy và chỉnh sửa khóa học / bài tập do mình tạo (`OwnerId`); Admin quản lý toàn bộ.
 * - Hỗ trợ tạo/sửa Khóa học, Chương, Bài học Markdown (kèm Live Preview), xuất bản Nháp <-> Công khai.
 * - Hỗ trợ quản lý Bài tập, nhập Test thủ công, upload gói `.zip` (`1.in`/`1.out`) và chấm kiểm tra bằng lời giải mẫu.
 */
import { useRef, useState } from 'react';
import JSZip from 'jszip';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FolderPlus,
  Plus,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { apiClient, getUserErrorMessage, isEndpointUnavailableError } from '@/api/client';
import { STARTER_CODE } from '@/api/seedData';
import { useAuth } from '@/context/AuthContext';
import { CodeEditor } from '@/components/CodeEditor';
import { ManageStatsView } from '@/components/ManageStatsView';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import {
  Button,
  Card,
  DifficultyBadge,
  Input,
  Modal,
  ProgressBar,
  Select,
  Textarea,
  VerdictBadge,
} from '@/components/ui/primitives';
import { formatDateTime, slugify } from '@/lib/utils';
import type {
  CourseLevel,
  CourseSummary,
  Difficulty,
  ManageProblemDetail,
  ProgrammingLanguage,
  UpsertChapterInput,
  UpsertCourseInput,
  UpsertLessonInput,
  UpsertProblemInput,
} from '@/types/api';

export function ManagePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'courses' | 'problems' | 'stats'>('courses');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Course Modal State
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseSummary | null>(null);
  const [courseForm, setCourseForm] = useState<UpsertCourseInput>({
    title: '',
    slug: '',
    description: '',
    level: 'Beginner',
    orderIndex: 1,
    sequentialLock: false,
  });

  // Chapter Form State
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [chapterEdit, setChapterEdit] = useState<(UpsertChapterInput & { id: string }) | null>(null);

  // Lesson Modal State
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonForm, setLessonForm] = useState<UpsertLessonInput>({
    chapterId: '',
    title: '',
    contentMarkdown: '# Tiêu đề bài học\n\nNội dung bài giảng viết bằng **Markdown**...',
    videoUrl: '',
    problemId: '',
    orderIndex: 1,
  });

  // Problem Modal State
  const [problemModalOpen, setProblemModalOpen] = useState(false);
  const [editingProblemId, setEditingProblemId] = useState<string | null>(null);
  const [problemForm, setProblemForm] = useState<{
    code: string;
    title: string;
    statementMarkdown: string;
    editorialMarkdown: string;
    difficulty: Difficulty;
    timeLimitMs: number;
    memoryLimitKb: number;
    tagsText: string;
    isPublic: boolean;
    testCases: Array<{ input: string; expectedOutput: string; isSample: boolean }>;
  }>({
    code: '',
    title: '',
    statementMarkdown: '## Đề bài\n\nMô tả bài toán...\n\n### Input\n...\n\n### Output\n...',
    editorialMarkdown: '### Hướng giải\n\nPhân tích thuật toán và độ phức tạp...',
    difficulty: 'Easy',
    timeLimitMs: 1000,
    memoryLimitKb: 262144,
    tagsText: 'Cơ bản',
    isPublic: true,
    testCases: [{ input: '1 2', expectedOutput: '3', isSample: true }],
  });

  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const [zipTargetProblemId, setZipTargetProblemId] = useState<string | null>(null);

  // Solution Validator Modal State (F18)
  const [validateTarget, setValidateTarget] = useState<ManageProblemDetail | null>(null);
  const [validateLang, setValidateLang] = useState<ProgrammingLanguage>('cpp');
  const [validateCode, setValidateCode] = useState<string>(STARTER_CODE.cpp);

  const {
    data: courses = [],
    isLoading: coursesLoading,
    error: coursesError,
  } = useQuery({
    queryKey: ['manage-courses'],
    queryFn: () => apiClient.getManageCourses(),
  });

  const {
    data: selectedCourse,
    isLoading: selectedCourseLoading,
    isFetching: selectedCourseFetching,
    error: selectedCourseError,
    refetch: reloadSelectedCourse,
  } = useQuery({
    queryKey: ['manage-course-detail', selectedCourseId],
    queryFn: () => apiClient.getManageCourseDetail(selectedCourseId!),
    enabled: Boolean(selectedCourseId),
  });

  const { data: courseLearners = [], isLoading: learnersLoading, error: learnersError } = useQuery({
    queryKey: ['manage-course-learners', selectedCourseId],
    queryFn: () => apiClient.getCourseLearners(selectedCourseId!),
    enabled: Boolean(selectedCourseId),
  });

  const {
    data: problems = [],
    isLoading: problemsLoading,
    error: problemsError,
  } = useQuery({
    queryKey: ['manage-problems'],
    queryFn: () => apiClient.getManageProblems(),
  });

  const manageProblemsUnavailable = isEndpointUnavailableError(problemsError);
  const {
    data: publicProblems = [],
    isFetching: publicProblemsFetching,
    error: publicProblemsError,
  } = useQuery({
    queryKey: ['problems', 'lesson-picker'],
    enabled: lessonModalOpen && manageProblemsUnavailable,
    queryFn: async () => {
      const requestedPageSize = 100;
      let result = await apiClient.getProblems({ page: 1, pageSize: requestedPageSize });
      const items = [...result.items];
      while (result.items.length > 0 && result.page * result.pageSize < result.total) {
        result = await apiClient.getProblems({ page: result.page + 1, pageSize: requestedPageSize });
        items.push(...result.items);
      }
      return items;
    },
  });
  const lessonProblems = manageProblemsUnavailable ? publicProblems : problems;
  const lessonProblemsError = manageProblemsUnavailable ? publicProblemsError : problemsError;
  const currentProblemOutsideList =
    lessonForm.problemId && !lessonProblems.some((problem) => problem.id === lessonForm.problemId);

  const refreshAll = () =>
    Promise.all(
      ['manage-courses', 'manage-course-detail', 'manage-problems', 'manage-stats', 'courses', 'course', 'lesson', 'problems', 'problem']
        .map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    );

  // Course Mutations
  const saveCourseMut = useMutation({
    mutationFn: () =>
      editingCourse
        ? apiClient.updateCourse(editingCourse.id, courseForm)
        : apiClient.createCourse(courseForm),
    onSuccess: (saved) => {
      refreshAll();
      setCourseModalOpen(false);
      setSelectedCourseId(saved.id);
      setFeedback('Đã lưu thông tin khóa học.');
    },
  });

  const publishCourseMut = useMutation({
    mutationFn: (id: string) => apiClient.togglePublishCourse(id),
    onSuccess: async (updated) => {
      setFeedback(
        updated.status === 'Published'
          ? `Đã xuất bản khóa "${updated.title}" cho người học!`
          : `Đã chuyển khóa "${updated.title}" về trạng thái Nháp.`
      );
      await refreshAll();
    },
    onError: (error) => setFeedback(getUserErrorMessage(error, 'Không thể đổi trạng thái xuất bản.')),
  });

  const deleteCourseMut = useMutation({
    mutationFn: (id: string) => apiClient.deleteCourse(id),
    onSuccess: (_, deletedId) => {
      setSelectedCourseId((currentId) => (currentId === deletedId ? null : currentId));
      setFeedback('Đã xóa khóa học.');
      return refreshAll();
    },
    onError: (error) => setFeedback(getUserErrorMessage(error, 'Không thể xóa khóa học.')),
  });

  const addChapterMut = useMutation({
    mutationFn: (course: NonNullable<typeof selectedCourse>) =>
      apiClient.createChapter({
        courseId: course.id,
        title: newChapterTitle.trim(),
        orderIndex: Math.max(0, ...course.chapters.map((chapter) => chapter.orderIndex)) + 1,
      }),
    onSuccess: () => {
      setNewChapterTitle('');
      refreshAll();
    },
    onError: (err) => setFeedback(err.message),
  });

  const updateChapterMut = useMutation({
    mutationFn: ({ id, ...input }: UpsertChapterInput & { id: string }) =>
      apiClient.updateChapter(id, { ...input, title: input.title.trim() }),
    onSuccess: () => {
      setChapterEdit(null);
      setFeedback('Đã lưu chương.');
      refreshAll();
    },
  });

  const deleteChapterMut = useMutation({
    mutationFn: (chapterId: string) => apiClient.deleteChapter(chapterId),
    onSuccess: () => refreshAll(),
    onError: (error) => setFeedback(getUserErrorMessage(error, 'Không thể xóa chương.')),
  });

  const saveLessonMut = useMutation({
    mutationFn: () => apiClient.upsertLesson(editingLessonId, lessonForm),
    onSuccess: () => {
      setLessonModalOpen(false);
      refreshAll();
      setFeedback('Đã lưu bài học.');
    },
  });

  const deleteLessonMut = useMutation({
    mutationFn: (lessonId: string) => apiClient.deleteLesson(lessonId),
    onSuccess: () => refreshAll(),
    onError: (error) => setFeedback(getUserErrorMessage(error, 'Không thể xóa bài học.')),
  });

  // Problem Mutations
  const saveProblemMut = useMutation({
    mutationFn: () => {
      const payload: UpsertProblemInput = {
        code: problemForm.code,
        title: problemForm.title,
        statementMarkdown: problemForm.statementMarkdown,
        editorialMarkdown: problemForm.editorialMarkdown,
        difficulty: problemForm.difficulty,
        timeLimitMs: Number(problemForm.timeLimitMs) || 1000,
        memoryLimitKb: Number(problemForm.memoryLimitKb) || 262144,
        tags: problemForm.tagsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isPublic: problemForm.isPublic,
        testCases: problemForm.testCases.map((tc, i) => ({
          ...tc,
          orderIndex: i + 1,
        })),
      };
      return apiClient.upsertProblem(editingProblemId, payload);
    },
    onSuccess: () => {
      setProblemModalOpen(false);
      refreshAll();
      setFeedback('Đã lưu bài tập và bộ test.');
    },
  });

  const deleteProblemMut = useMutation({
    mutationFn: (id: string) => apiClient.deleteProblem(id),
    onSuccess: () => {
      refreshAll();
      setFeedback('Đã xóa bài tập.');
    },
    onError: (err) => setFeedback(getUserErrorMessage(err, 'Không thể xóa bài tập.')),
  });

  const uploadZipMut = useMutation({
    mutationFn: ({ problemId, file }: { problemId: string; file: File }) =>
      apiClient.uploadTestsZip(problemId, file),
    onSuccess: (res) => {
      refreshAll();
      setFeedback(`Đã nhập thành công ${res.importedCount} cặp test (.in/.out) từ file .zip!`);
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Lỗi khi đọc file .zip.'),
  });

  const validateSolutionMut = useMutation({
    mutationFn: () =>
      apiClient.validateProblemSolution(validateTarget!.id, {
        language: validateLang,
        sourceCode: validateCode,
      }),
  });
  const validateResult = validateSolutionMut.data;

  const openNewCourseModal = () => {
    saveCourseMut.reset();
    setEditingCourse(null);
    setCourseForm({
      title: '',
      slug: '',
      description: '',
      level: 'Beginner',
      orderIndex: courses.length + 1,
      sequentialLock: false,
    });
    setCourseModalOpen(true);
  };

  const openEditCourseModal = (c: CourseSummary) => {
    saveCourseMut.reset();
    setEditingCourse(c);
    setCourseForm({
      title: c.title,
      slug: c.slug,
      description: c.description,
      level: c.level,
      orderIndex: c.orderIndex,
      sequentialLock: Boolean(c.sequentialLock),
    });
    setCourseModalOpen(true);
  };

  const openEditLessonModal = async (lessonId: string) => {
    try {
      const detail = await apiClient.getLesson(lessonId);
      saveLessonMut.reset();
      setEditingLessonId(detail.id);
      setLessonForm({
        chapterId: detail.chapterId,
        title: detail.title,
        contentMarkdown: detail.contentMarkdown,
        videoUrl: detail.videoUrl || '',
        problemId: detail.problemId || '',
        orderIndex: detail.orderIndex,
      });
      setLessonModalOpen(true);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không thể tải nội dung bài học.');
    }
  };

  const openNewProblemModal = () => {
    saveProblemMut.reset();
    setEditingProblemId(null);
    setProblemForm({
      code: '',
      title: '',
      statementMarkdown: '## Đề bài\n\nNhập mô tả bài toán tại đây...\n\n### Dữ liệu vào\n...\n\n### Kết quả\n...',
      editorialMarkdown: '### Phân tích lời giải\n\nChỉ hiển thị cho người học sau khi nộp bài đạt **AC**.',
      difficulty: 'Easy',
      timeLimitMs: 1000,
      memoryLimitKb: 262144,
      tagsText: 'Nhập xuất, Cơ bản',
      isPublic: true,
      testCases: [
        { input: '1 2', expectedOutput: '3', isSample: true },
        { input: '10 20', expectedOutput: '30', isSample: false },
      ],
    });
    setProblemModalOpen(true);
  };

  const openEditProblemModal = (p: ManageProblemDetail) => {
    saveProblemMut.reset();
    setEditingProblemId(p.id);
    setProblemForm({
      code: p.code,
      title: p.title,
      statementMarkdown: p.statementMarkdown,
      editorialMarkdown: p.editorialMarkdown ?? '',
      difficulty: p.difficulty,
      timeLimitMs: p.timeLimitMs,
      memoryLimitKb: p.memoryLimitKb,
      tagsText: p.tags.join(', '),
      isPublic: p.isPublic,
      testCases:
        p.allTestCases.length > 0
          ? p.allTestCases.map((tc) => ({
              input: tc.input,
              expectedOutput: tc.expectedOutput,
              isSample: tc.isSample,
            }))
          : [{ input: '', expectedOutput: '', isSample: true }],
    });
    setProblemModalOpen(true);
  };

  const handleDownloadSampleZip = async () => {
    const zip = new JSZip();
    zip.file('1.in', '5 7\n');
    zip.file('1.out', '12\n');
    zip.file('2.in', '100 250\n');
    zip.file('2.out', '350\n');
    zip.file('3.in', '-50 50\n');
    zip.file('3.out', '0\n');
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-tests-sum2.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Khu quản lý nội dung</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {user?.role === 'Admin'
              ? 'Chế độ Quản trị (Admin): Bạn đang thấy và có quyền chỉnh sửa nội dung của mọi Tác giả.'
              : 'Chế độ Tác giả (Author): Quản lý các khóa học, bài giảng và bài tập do bạn biên soạn.'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('courses')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'courses'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Khóa học ({courses.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('problems')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'problems'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Code2 className="w-4 h-4" />
            Bài tập &amp; Test ({problems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'stats'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Thống kê
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-sm text-indigo-800 dark:text-indigo-200 flex items-center justify-between">
          <span role="status">{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold underline">
            Đóng
          </button>
        </div>
      )}

      {/* ==================== TAB 3: ANALYTICS DASHBOARD ==================== */}
      {activeTab === 'stats' && <ManageStatsView />}

      {/* ==================== TAB 1: COURSES ==================== */}
      {activeTab === 'courses' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Danh sách khóa học</h2>
              <Button size="sm" onClick={openNewCourseModal}>
                <Plus className="w-4 h-4" />
                Tạo khóa học
              </Button>
            </div>

            <div className="space-y-3">
              {coursesLoading ? (
                <Card className="p-6 text-center text-xs text-slate-500">Đang tải khóa học quản lý...</Card>
              ) : coursesError ? (
                <Card className="p-6 text-center">
                  <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                    {getUserErrorMessage(coursesError, 'Không tải được danh sách khóa học quản lý.')}
                  </p>
                </Card>
              ) : courses.length === 0 ? (
                <Card className="p-6 text-center text-xs text-slate-500">
                  Chưa có khóa học nào. Bấm "Tạo khóa học" để bắt đầu.
                </Card>
              ) : (
                courses.map((c) => {
                const selected = c.id === selectedCourseId;
                return (
                  <Card
                    key={c.id}
                    onClick={() => setSelectedCourseId(c.id)}
                    className={`p-4 cursor-pointer transition-all ${
                      selected
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                        : 'hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            c.status === 'Published'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {c.status === 'Published' ? (
                            <>
                              <Eye className="w-3 h-3" /> Đã xuất bản
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" /> Bản nháp
                            </>
                          )}
                        </span>
                        <h3 className="font-bold text-slate-900 dark:text-white mt-1.5">{c.title}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          /{c.slug} · {c.chapterCount} chương · {c.lessonCount} bài · Tác giả: {c.ownerName}
                        </p>
                      </div>
                    </div>

                    <div
                      className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant={c.status === 'Published' ? 'outline' : 'success'}
                        size="sm"
                        disabled={publishCourseMut.isPending || deleteCourseMut.isPending}
                        onClick={() => publishCourseMut.mutate(c.id)}
                      >
                        {c.status === 'Published' ? 'Chuyển về Nháp' : 'Xuất bản ngay'}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditCourseModal(c)}>
                        <Edit3 className="w-3.5 h-3.5" /> Sửa
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Xóa khóa học ${c.title}`}
                        disabled={deleteCourseMut.isPending || publishCourseMut.isPending}
                        className="text-rose-600 hover:text-rose-700"
                        onClick={() => {
                          if (window.confirm(`Xóa khóa học "${c.title}"?`)) {
                            deleteCourseMut.mutate(c.id);
                          }
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </Card>
                );
              })
              )}
            </div>
          </div>

          {/* Right Panel: Selected Course Chapters & Lessons */}
          <div className="lg:col-span-7">
            {selectedCourseLoading ? (
              <Card role="status" className="p-6 text-center text-sm text-slate-500">
                Đang tải nội dung khóa học...
              </Card>
            ) : selectedCourseError ? (
              <Card className="p-6 text-center space-y-3">
                <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                  {getUserErrorMessage(selectedCourseError, 'Không thể tải nội dung khóa học.')}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={selectedCourseFetching}
                  onClick={() => void reloadSelectedCourse()}
                >
                  Thử tải lại khóa học
                </Button>
              </Card>
            ) : !selectedCourse ? (
              <Card className="p-12 text-center text-sm text-slate-500">
                Chọn một khóa học ở cột bên trái để biên tập Chương và Bài học Markdown.
              </Card>
            ) : (
              <Card className="p-5 sm:p-6 space-y-5">
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Biên tập cấu trúc mục lục
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedCourse.title}
                  </h2>
                </div>

                {/* Add Chapter Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newChapterTitle.trim() && !addChapterMut.isPending) addChapterMut.mutate(selectedCourse);
                  }}
                  className="flex gap-2"
                >
                  <Input
                    placeholder="Tên chương mới (VD: Chương 4: Đệ quy & Quay lui)..."
                    value={newChapterTitle}
                    onChange={(e) => setNewChapterTitle(e.target.value)}
                  />
                  <Button type="submit" disabled={!newChapterTitle.trim() || addChapterMut.isPending}>
                    <FolderPlus className="w-4 h-4" />
                    Thêm chương
                  </Button>
                </form>

                <div className="space-y-4">
                  {selectedCourse.chapters.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2">
                        <span className="break-words min-w-0 font-semibold text-sm text-slate-900 dark:text-white">
                          {ch.title}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Sửa chương ${ch.title}`}
                            onClick={() => {
                              updateChapterMut.reset();
                              setChapterEdit({ id: ch.id, courseId: selectedCourse.id, title: ch.title, orderIndex: ch.orderIndex });
                            }}
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Sửa
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              saveLessonMut.reset();
                              setEditingLessonId(null);
                              setLessonForm({
                                chapterId: ch.id,
                                title: '',
                                contentMarkdown:
                                  '# Tiêu đề bài giảng\n\nViết nội dung lý thuyết bằng **Markdown** và ví dụ code:\n\n```cpp\n#include <iostream>\n```',
                                videoUrl: '',
                                problemId: '',
                                orderIndex: ch.lessons.length + 1,
                              });
                              setLessonModalOpen(true);
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" /> Thêm bài học
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Xóa chương ${ch.title}`}
                            disabled={deleteChapterMut.isPending}
                            className="text-rose-600"
                            onClick={() => {
                              if (window.confirm(`Xóa "${ch.title}" và các bài học bên trong?`)) {
                                deleteChapterMut.mutate(ch.id);
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {ch.lessons.length === 0 ? (
                          <div className="px-4 py-4 text-xs text-slate-400 text-center">
                            Chưa có bài học nào trong chương này.
                          </div>
                        ) : (
                          ch.lessons.map((l) => (
                            <div
                              key={l.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                            >
                              <div>
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  {l.title}
                                </div>
                                {l.problemCode && (
                                  <span className="text-xs font-mono text-indigo-600 dark:text-indigo-400">
                                    Gắn bài tập: #{l.problemCode}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openEditLessonModal(l.id)}
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> Sửa
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Xóa bài học ${l.title}`}
                                  disabled={deleteLessonMut.isPending}
                                  className="text-rose-600"
                                  onClick={() => {
                                    if (window.confirm(`Xóa bài học "${l.title}"?`)) {
                                      deleteLessonMut.mutate(l.id);
                                    }
                                  }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Enrolled Learners Progress (F19) */}
                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Người học đã đăng ký khóa này ({courseLearners.length})
                  </h3>

                  {learnersLoading ? (
                    <p role="status" className="text-xs text-slate-500">Đang tải danh sách học viên...</p>
                  ) : learnersError ? (
                    <p role="alert" className="text-xs text-slate-500">
                      {getUserErrorMessage(
                        learnersError,
                        'Không tải được danh sách học viên.',
                        'Tính năng theo dõi học viên đăng ký khóa đang chờ Backend triển khai.'
                      )}
                    </p>
                  ) : courseLearners.length === 0 ? (
                    <p className="text-xs text-slate-500">Chưa có người học nào đăng ký khóa học này.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                      {courseLearners.map((lr) => (
                        <div
                          key={lr.userId}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {lr.displayName}{' '}
                              <span className="font-mono font-normal text-slate-400">({lr.email})</span>
                            </div>
                            <div className="text-slate-500 mt-0.5">
                              {lr.lastSubmission ? (
                                <>
                                  Bài nộp gần nhất: <b>#{lr.lastSubmission.problemCode}</b> (
                                  {lr.lastSubmission.verdict ?? 'Pending'}) lúc{' '}
                                  {formatDateTime(lr.lastSubmission.createdAt)}
                                </>
                              ) : (
                                'Chưa có lượt nộp bài trong khóa'
                              )}
                            </div>
                          </div>

                          <div className="w-44 shrink-0 space-y-1">
                            <div className="flex justify-between">
                              <span className="text-slate-500">
                                {lr.completedLessons}/{lr.totalLessons} bài
                              </span>
                              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                {lr.progressPercent}%
                              </span>
                            </div>
                            <ProgressBar value={lr.progressPercent} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: PROBLEMS & TESTS ==================== */}
      {activeTab === 'problems' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button onClick={openNewProblemModal}>
                <Plus className="w-4 h-4" />
                Tạo bài tập mới
              </Button>
              <Button variant="outline" onClick={handleDownloadSampleZip}>
                <Download className="w-4 h-4" />
                Tải file mẫu .zip (1.in/1.out)
              </Button>
            </div>
            <span className="text-xs text-slate-500">
              Hỗ trợ nhập bộ test trực tiếp trên form hoặc upload gói nén <code>.zip</code> chứa các cặp{' '}
              <code>1.in / 1.out</code>.
            </span>
          </div>

          <input
            ref={zipInputRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && zipTargetProblemId) {
                uploadZipMut.mutate({ problemId: zipTargetProblemId, file });
              }
              e.target.value = '';
            }}
          />

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5">Mã</th>
                    <th className="px-4 py-3.5">Tên bài tập</th>
                    <th className="px-4 py-3.5">Độ khó</th>
                    <th className="px-4 py-3.5">Bộ Test</th>
                    <th className="px-4 py-3.5">Trạng thái</th>
                    <th className="px-4 py-3.5">Tác giả</th>
                    <th className="px-4 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {problemsLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                        Đang tải bài tập quản lý...
                      </td>
                    </tr>
                  ) : problemsError ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center">
                        <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                          {getUserErrorMessage(
                            problemsError,
                            'Không tải được danh sách bài tập quản lý.',
                            'API quản lý bài tập (/api/manage/problems) đang chờ Backend triển khai.'
                          )}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    problems.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {p.code}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                        {p.title}
                      </td>
                      <td className="px-4 py-3.5">
                        <DifficultyBadge difficulty={p.difficulty} />
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono text-slate-600 dark:text-slate-300">
                        {p.allTestCases.length} test ({p.sampleTestCases.length} mẫu,{' '}
                        {p.allTestCases.length - p.sampleTestCases.length} ẩn)
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {p.isPublic ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Công khai</span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">Ẩn (Nháp)</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">{p.ownerName}</td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setValidateTarget(p);
                              validateSolutionMut.reset();
                              const lang = p.tags.includes('C17') ? 'c' : 'cpp';
                              setValidateLang(lang);
                              setValidateCode(STARTER_CODE[lang]);
                            }}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            Kiểm tra đề
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setZipTargetProblemId(p.id);
                              zipInputRef.current?.click();
                            }}
                          >
                            <FileArchive className="w-3.5 h-3.5" />
                            Upload .zip
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEditProblemModal(p)}>
                            <Edit3 className="w-3.5 h-3.5" /> Sửa
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600"
                            aria-label={`Xóa bài tập ${p.code}`}
                            onClick={() => {
                              if (window.confirm(`Xóa bài tập ${p.code}?`)) {
                                deleteProblemMut.mutate(p.id);
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(chapterEdit)}
        onClose={() => {
          if (!updateChapterMut.isPending) setChapterEdit(null);
        }}
        title="Chỉnh sửa chương"
        maxWidth="max-w-md"
      >
        {chapterEdit && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (chapterEdit.title.trim() && !updateChapterMut.isPending) updateChapterMut.mutate(chapterEdit);
            }}
          >
            <label className="block space-y-1 text-sm">
              <span>Tên chương</span>
              <Input
                required
                value={chapterEdit.title}
                onChange={(e) => setChapterEdit({ ...chapterEdit, title: e.target.value })}
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span>Thứ tự</span>
              <Input
                required
                type="number"
                min={1}
                value={chapterEdit.orderIndex || ''}
                onChange={(e) => setChapterEdit({ ...chapterEdit, orderIndex: Number(e.target.value) })}
              />
            </label>
            {updateChapterMut.error && (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{updateChapterMut.error.message}</p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={!chapterEdit.title.trim() || updateChapterMut.isPending}>
                {updateChapterMut.isPending ? 'Đang lưu...' : 'Lưu chương'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ==================== MODAL: COURSE ==================== */}
      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? 'Chỉnh sửa khóa học' : 'Tạo khóa học mới'}
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCourseMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Tên khóa học</label>
            <Input
              required
              value={courseForm.title}
              onChange={(e) => {
                const title = e.target.value;
                setCourseForm((prev) => ({
                  ...prev,
                  title,
                  slug: editingCourse ? prev.slug : slugify(title),
                }));
              }}
              placeholder="VD: Nhập môn Java Hướng đối tượng"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Đường dẫn (Slug)</label>
              <Input
                required
                value={courseForm.slug}
                onChange={(e) => setCourseForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cấp độ</label>
              <Select
                value={courseForm.level}
                onChange={(e) =>
                  setCourseForm((prev) => ({ ...prev, level: e.target.value as CourseLevel }))
                }
              >
                <option value="Beginner">Cơ bản</option>
                <option value="Intermediate">Trung cấp</option>
                <option value="Advanced">Nâng cao</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Mô tả khóa học</label>
            <Textarea
              rows={3}
              value={courseForm.description}
              onChange={(e) => setCourseForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(courseForm.sequentialLock)}
              onChange={(e) =>
                setCourseForm((prev) => ({ ...prev, sequentialLock: e.target.checked }))
              }
            />
            Bật chế độ mở khóa tuần tự (phải hoàn thành bài trước mới học được bài tiếp theo)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            {saveCourseMut.error && (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {getUserErrorMessage(saveCourseMut.error, 'Không thể lưu khóa học.')}
              </p>
            )}
            <Button type="button" variant="outline" onClick={() => setCourseModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveCourseMut.isPending}>
              {saveCourseMut.isPending ? 'Đang lưu...' : 'Lưu khóa học'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ==================== MODAL: LESSON MARKDOWN EDITOR ==================== */}
      <Modal
        open={lessonModalOpen}
        onClose={() => {
          if (!saveLessonMut.isPending) setLessonModalOpen(false);
        }}
        title={editingLessonId ? 'Biên tập bài học Markdown' : 'Thêm bài học mới'}
        maxWidth="max-w-5xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!saveLessonMut.isPending) saveLessonMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label htmlFor="lesson-title" className="block text-xs font-semibold mb-1">Tiêu đề bài học</label>
              <Input
                id="lesson-title"
                required
                value={lessonForm.title}
                onChange={(e) => setLessonForm((prev) => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Link YouTube (tùy chọn)</label>
              <Input
                placeholder="https://www.youtube.com/watch?v=..."
                value={lessonForm.videoUrl || ''}
                onChange={(e) => setLessonForm((prev) => ({ ...prev, videoUrl: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="lesson-problem" className="block text-xs font-semibold mb-1">Gắn bài tập thực hành</label>
              <Select
                id="lesson-problem"
                value={lessonForm.problemId || ''}
                onChange={(e) => setLessonForm((prev) => ({ ...prev, problemId: e.target.value }))}
              >
                <option value="">-- Không gắn bài tập --</option>
                {currentProblemOutsideList && (
                  <option value={lessonForm.problemId || ''}>Bài tập đang gắn</option>
                )}
                {lessonProblems.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.code}] {p.title}
                  </option>
                ))}
              </Select>
              {(problemsLoading || publicProblemsFetching) && (
                <p role="status" className="mt-1 text-xs text-slate-500">Đang tải bài tập...</p>
              )}
              {lessonProblemsError && (
                <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                  {getUserErrorMessage(lessonProblemsError, 'Không thể tải danh sách bài tập.')}
                </p>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Soạn thảo Markdown</label>
              <Textarea
                rows={14}
                className="font-mono text-xs"
                value={lessonForm.contentMarkdown}
                onChange={(e) =>
                  setLessonForm((prev) => ({ ...prev, contentMarkdown: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Xem trước trực tiếp (Live Preview)</label>
              <div className="h-[302px] overflow-y-auto p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950">
                <MarkdownRenderer content={lessonForm.contentMarkdown} />
              </div>
            </div>
          </div>

          {saveLessonMut.error && (
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {getUserErrorMessage(saveLessonMut.error, 'Không thể lưu bài học. Vui lòng thử lại.')}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saveLessonMut.isPending}
              onClick={() => setLessonModalOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={saveLessonMut.isPending}>
              {saveLessonMut.isPending ? 'Đang lưu...' : 'Lưu bài học'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ==================== MODAL: PROBLEM & TEST CASES ==================== */}
      <Modal
        open={problemModalOpen}
        onClose={() => setProblemModalOpen(false)}
        title={editingProblemId ? 'Chỉnh sửa bài tập & Bộ test' : 'Tạo bài tập mới'}
        maxWidth="max-w-5xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveProblemMut.mutate();
          }}
          className="space-y-5"
        >
          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Mã bài (Unique)</label>
              <Input
                required
                placeholder="VD: FIBO"
                maxLength={20}
                pattern="[A-Za-z0-9_\-]+"
                title="Dùng chữ, số, dấu gạch ngang hoặc gạch dưới"
                className="font-mono uppercase"
                value={problemForm.code}
                onChange={(e) =>
                  setProblemForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Tên bài tập</label>
              <Input
                required
                placeholder="Số Fibonacci thứ N"
                maxLength={200}
                value={problemForm.title}
                onChange={(e) => setProblemForm((prev) => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Độ khó</label>
              <Select
                value={problemForm.difficulty}
                onChange={(e) =>
                  setProblemForm((prev) => ({ ...prev, difficulty: e.target.value as Difficulty }))
                }
              >
                <option value="Easy">Dễ (Easy)</option>
                <option value="Medium">Trung bình (Medium)</option>
                <option value="Hard">Khó (Hard)</option>
              </Select>
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold mb-1">Giới hạn thời gian (ms)</label>
              <Input
                type="number"
                min={100}
                max={10000}
                value={problemForm.timeLimitMs}
                onChange={(e) =>
                  setProblemForm((prev) => ({ ...prev, timeLimitMs: Number(e.target.value) }))
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Giới hạn RAM (KB)</label>
              <Input
                type="number"
                min={16384}
                max={262144}
                value={problemForm.memoryLimitKb}
                onChange={(e) =>
                  setProblemForm((prev) => ({ ...prev, memoryLimitKb: Number(e.target.value) }))
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tags (phân cách dấu phẩy)</label>
              <Input
                value={problemForm.tagsText}
                onChange={(e) => setProblemForm((prev) => ({ ...prev, tagsText: e.target.value }))}
              />
            </div>
            <label className="flex items-center gap-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={problemForm.isPublic}
                onChange={(e) =>
                  setProblemForm((prev) => ({ ...prev, isPublic: e.target.checked }))
                }
              />
              Công khai trong kho bài tập
            </label>
          </div>

          {/* Markdown Statement + Preview */}
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Đề bài (Markdown)</label>
              <Textarea
                rows={10}
                className="font-mono text-xs"
                value={problemForm.statementMarkdown}
                onChange={(e) =>
                  setProblemForm((prev) => ({ ...prev, statementMarkdown: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Xem trước đề bài</label>
              <div className="h-[222px] overflow-y-auto p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950">
                <MarkdownRenderer content={problemForm.statementMarkdown} />
              </div>
            </div>
          </div>

          {/* Editorial Markdown (F15 — Unlocked after AC) */}
          <div>
            <label className="block text-xs font-semibold mb-1">
              Lời giải chi tiết / Editorial (Markdown — người học chỉ xem được sau khi đạt AC)
            </label>
            <Textarea
              rows={4}
              className="font-mono text-xs"
              placeholder="Giải thích ý tưởng thuật toán, độ phức tạp và các trường hợp biên..."
              value={problemForm.editorialMarkdown}
              onChange={(e) =>
                setProblemForm((prev) => ({ ...prev, editorialMarkdown: e.target.value }))
              }
            />
          </div>

          {/* Test Cases Editor */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Danh sách bộ Test ({problemForm.testCases.length} test)
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setProblemForm((prev) => ({
                    ...prev,
                    testCases: [
                      ...prev.testCases,
                      { input: '', expectedOutput: '', isSample: false },
                    ],
                  }))
                }
              >
                <Plus className="w-3.5 h-3.5" /> Thêm Test Case
              </Button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {problemForm.testCases.map((tc, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 grid sm:grid-cols-12 gap-2.5 items-start"
                >
                  <div className="sm:col-span-5">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1">
                      Test #{idx + 1} — Input
                    </div>
                    <Textarea
                      rows={2}
                      className="font-mono text-xs min-h-[56px]"
                      value={tc.input}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProblemForm((prev) => {
                          const next = [...prev.testCases];
                          next[idx] = { ...next[idx], input: val };
                          return { ...prev, testCases: next };
                        });
                      }}
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1">
                      Expected Output
                    </div>
                    <Textarea
                      rows={2}
                      required
                      className="font-mono text-xs min-h-[56px]"
                      value={tc.expectedOutput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProblemForm((prev) => {
                          const next = [...prev.testCases];
                          next[idx] = { ...next[idx], expectedOutput: val };
                          return { ...prev, testCases: next };
                        });
                      }}
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-col justify-between gap-2 pt-5">
                    <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tc.isSample}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setProblemForm((prev) => {
                            const next = [...prev.testCases];
                            next[idx] = { ...next[idx], isSample: checked };
                            return { ...prev, testCases: next };
                          });
                        }}
                      />
                      Test mẫu
                    </label>
                    {problemForm.testCases.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setProblemForm((prev) => ({
                            ...prev,
                            testCases: prev.testCases.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-xs text-rose-600 hover:underline text-left"
                      >
                        Xóa test
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            {saveProblemMut.error && (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {getUserErrorMessage(saveProblemMut.error, 'Không thể lưu bài tập.')}
              </p>
            )}
            <Button type="button" variant="outline" onClick={() => setProblemModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveProblemMut.isPending}>
              {saveProblemMut.isPending ? 'Đang lưu...' : 'Lưu bài tập & Bộ test'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ==================== MODAL: VALIDATE REFERENCE SOLUTION (F18) ==================== */}
      <Modal
        open={Boolean(validateTarget)}
        onClose={() => setValidateTarget(null)}
        title={`Kiểm tra bộ test bằng lời giải mẫu — ${validateTarget ? `#${validateTarget.code}` : ''}`}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Dán lời giải chuẩn của Tác giả để chấm thử với toàn bộ {validateTarget?.allTestCases.length ?? 0} test
            cases. Nếu lời giải mẫu không đạt <b>AC</b> nghĩa là bộ test đang có sai sót!
          </p>

          <div className="flex items-center justify-between gap-3">
            <Select
              className="w-48"
              value={validateLang}
              disabled={validateSolutionMut.isPending}
              onChange={(e) => {
                const l = e.target.value as ProgrammingLanguage;
                setValidateLang(l);
                setValidateCode(STARTER_CODE[l]);
                validateSolutionMut.reset();
              }}
            >
              <option value="c">C17 (GCC 14)</option>
              <option value="cpp">C++17 (GCC 14)</option>
              <option value="python">Python 3.12</option>
              <option value="java">Java 21</option>
            </Select>

            <Button
              variant="success"
              disabled={validateSolutionMut.isPending}
              onClick={() => validateSolutionMut.mutate()}
            >
              {validateSolutionMut.isPending ? 'Đang chấm kiểm tra...' : 'Chấm đối chiếu toàn bộ Test'}
            </Button>
          </div>

          <div className="h-64 rounded-xl overflow-hidden border border-slate-800">
            <CodeEditor
              language={validateLang}
              value={validateCode}
              onChange={(v) => {
                setValidateCode(v ?? '');
                validateSolutionMut.reset();
              }}
              readOnly={validateSolutionMut.isPending}
              fontSize={13}
            />
          </div>

          {validateSolutionMut.error && (
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {getUserErrorMessage(validateSolutionMut.error, 'Không thể chấm lời giải mẫu.')}
            </p>
          )}
          {validateResult && (
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                validateResult.isValid
                  ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800'
                  : 'bg-rose-50/70 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold">
                  {validateResult.isValid ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" /> Bộ test hợp lệ! Đáp án mẫu vượt qua{' '}
                      {validateResult.passedCount}/{validateResult.totalCount} test.
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                      <ShieldAlert className="w-4 h-4" /> Cảnh báo: Đáp án mẫu không đạt AC (
                      {validateResult.passedCount}/{validateResult.totalCount} test) — kiểm tra lại bộ test!
                    </span>
                  )}
                </div>
                <VerdictBadge status="Done" verdict={validateResult.verdict} />
              </div>

              {validateResult.compileOutput && (
                <pre className="p-2.5 rounded-lg bg-slate-900 text-rose-300 font-mono text-xs overflow-x-auto">
                  {validateResult.compileOutput}
                </pre>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
