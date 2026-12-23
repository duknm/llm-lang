// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm nút mở trình soạn từ vựng của bài học
// 2026-12-23: thêm ô ngôn ngữ và nhãn kỳ thi cho khóa học, nút mở trình soạn quiz của bài học
// 2026-12-18: gỡ tab bài tập & test, upload .zip, kiểm tra lời giải mẫu, chọn bài tập cho bài học và bài nộp gần nhất của học viên

/**
 * Khu quản lý nội dung dùng chung cho Tác giả (Author) và Quản trị viên (Admin) (F10, F19):
 * - Author chỉ nhìn thấy và chỉnh sửa khóa học do mình tạo (`OwnerId`); Admin quản lý toàn bộ.
 * - Hỗ trợ tạo/sửa Khóa học, Chương, Bài học Markdown (kèm Live Preview), xuất bản Nháp <-> Công khai.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BookOpen,
  Edit3,
  Eye,
  EyeOff,
  FolderPlus,
  Languages,
  ListChecks,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { LessonWordsEditor } from '@/components/LessonWordsEditor';
import { ManageStatsView } from '@/components/ManageStatsView';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { QuizEditor } from '@/components/QuizEditor';
import {
  Button,
  Card,
  Input,
  Modal,
  ProgressBar,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import { slugify } from '@/lib/utils';
import type {
  CourseLevel,
  CourseSummary,
  UpsertChapterInput,
  UpsertCourseInput,
  UpsertLessonInput,
} from '@/types/api';

/** Suggestions only: any text is allowed. */
const TRACK_SUGGESTIONS = ['HSK', 'TOCFL', 'TOEIC', 'IELTS'];

export function ManagePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'courses' | 'stats'>('courses');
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
    languageCode: '',
    track: '',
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
    orderIndex: 1,
  });

  const [wordsLesson, setWordsLesson] = useState<{ id: string; title: string } | null>(null);
  const [quizLesson, setQuizLesson] = useState<{ id: string; title: string } | null>(null);

  const { data: languages = [], error: languagesError } = useQuery({
    queryKey: ['languages'],
    queryFn: () => apiClient.getLanguages(),
  });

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

  const refreshAll = () =>
    Promise.all(
      ['manage-courses', 'manage-course-detail', 'manage-stats', 'courses', 'course', 'lesson']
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
      languageCode: '',
      track: '',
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
      languageCode: c.languageCode ?? '',
      track: c.track ?? '',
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
        orderIndex: detail.orderIndex,
      });
      setLessonModalOpen(true);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không thể tải nội dung bài học.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Khu quản lý nội dung</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {user?.role === 'Admin'
              ? 'Chế độ Quản trị (Admin): Bạn đang thấy và có quyền chỉnh sửa nội dung của mọi Tác giả.'
              : 'Chế độ Tác giả (Author): Quản lý các khóa học và bài giảng do bạn biên soạn.'}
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
                              </div>
                              <div className="flex flex-wrap items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Từ vựng của bài ${l.title}`}
                                  onClick={() => setWordsLesson({ id: l.id, title: l.title })}
                                >
                                  <Languages className="w-3.5 h-3.5" /> Từ vựng
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Quiz của bài ${l.title}`}
                                  onClick={() => setQuizLesson({ id: l.id, title: l.title })}
                                >
                                  <ListChecks className="w-3.5 h-3.5" /> Quiz
                                </Button>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="course-language" className="block text-xs font-semibold mb-1">Ngôn ngữ</label>
              <Select
                id="course-language"
                required
                value={courseForm.languageCode}
                onChange={(e) => setCourseForm((prev) => ({ ...prev, languageCode: e.target.value }))}
              >
                <option value="" disabled>Chọn ngôn ngữ</option>
                {languages.map((language) => (
                  <option key={language.code} value={language.code}>{language.name}</option>
                ))}
              </Select>
              {languagesError && (
                <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                  {getUserErrorMessage(languagesError, 'Không tải được danh sách ngôn ngữ.')}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="course-track" className="block text-xs font-semibold mb-1">Kỳ thi (tùy chọn)</label>
              <Input
                id="course-track"
                list="course-track-suggestions"
                maxLength={50}
                placeholder="VD: HSK"
                value={courseForm.track ?? ''}
                onChange={(e) => setCourseForm((prev) => ({ ...prev, track: e.target.value }))}
              />
              <datalist id="course-track-suggestions">
                {TRACK_SUGGESTIONS.map((track) => <option key={track} value={track} />)}
              </datalist>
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

      {wordsLesson && (
        <LessonWordsEditor
          lesson={wordsLesson}
          language={languages.find((l) => l.code === selectedCourse?.languageCode)}
          onClose={() => setWordsLesson(null)}
          onDone={(message) => {
            setWordsLesson(null);
            setFeedback(message);
            void refreshAll();
          }}
        />
      )}

      {quizLesson && (
        <QuizEditor
          lesson={quizLesson}
          language={languages.find((l) => l.code === selectedCourse?.languageCode)}
          onClose={() => setQuizLesson(null)}
          onDone={(message) => {
            setQuizLesson(null);
            setFeedback(message);
            void refreshAll();
          }}
        />
      )}
    </div>
  );
}
