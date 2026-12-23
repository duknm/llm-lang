// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem; thêm nút Tải lại cho danh sách khóa và ngôn ngữ
// 2026-12-24: khóa cửa sổ khóa, chương, bài khi đang lưu; lỗi hiện trong khung đỏ
// 2026-12-24: mất phản hồi khi xuất bản, xóa, thêm chương, tạo bài thì tải lại rồi mới cho bấm tiếp
// 2026-12-23: sửa khóa học thì làm mới cả số liệu của trang gia sư
// 2026-12-23: chuyển danh sách người học sang trang Tiến độ lớp, thay bằng nút mở trang đó
// 2026-12-23: thêm nút mở trình soạn từ vựng của bài học
// 2026-12-23: thêm ô ngôn ngữ và nhãn kỳ thi cho khóa học, nút mở trình soạn quiz của bài học
// 2026-12-18: gỡ tab bài tập & test, upload .zip, kiểm tra lời giải mẫu, chọn bài tập cho bài học và bài nộp gần nhất của học viên

/**
 * Khu quản lý nội dung dùng chung cho Tác giả (Author) và Quản trị viên (Admin) (F10, F19):
 * - Author chỉ nhìn thấy và chỉnh sửa khóa học do mình tạo (`OwnerId`); Admin quản lý toàn bộ.
 * - Hỗ trợ tạo/sửa Khóa học, Chương, Bài học Markdown (kèm Live Preview), xuất bản Nháp <-> Công khai.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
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
import { ConnectionError, apiClient, getUserErrorMessage, isAccessLost } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { LessonWordsEditor } from '@/components/LessonWordsEditor';
import { ManageStatsView } from '@/components/ManageStatsView';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuizEditor } from '@/components/QuizEditor';
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import { cn, slugify } from '@/lib/utils';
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
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  /** When a change last got no answer. Until newer data arrives, nobody knows whether it was saved. */
  const [unconfirmedSince, setUnconfirmedSince] = useState(0);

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

  const languagesQuery = useQuery({ queryKey: ['languages'], queryFn: () => apiClient.getLanguages() });
  const languages = shownData(languagesQuery) ?? [];

  const coursesQuery = useQuery({ queryKey: ['manage-courses'], queryFn: () => apiClient.getManageCourses() });
  const courses = shownData(coursesQuery);

  const selectedCourseQuery = useQuery({
    queryKey: ['manage-course-detail', selectedCourseId],
    queryFn: () => apiClient.getManageCourseDetail(selectedCourseId!),
    enabled: Boolean(selectedCourseId),
  });
  const selectedCourse = shownData(selectedCourseQuery);

  const isUnconfirmed = (query: UseQueryResult<unknown>) =>
    query.dataUpdatedAt < unconfirmedSince && !(isAccessLost(query.error) && query.errorUpdatedAt >= unconfirmedSince);
  // Pressing again too early would undo a publish that worked, or add the same chapter or lesson twice.
  const isListUnconfirmed = isUnconfirmed(coursesQuery);
  const isContentUnconfirmed = isUnconfirmed(selectedCourseQuery);

  const refreshAll = () =>
    Promise.all(
      [
        'manage-courses', 'manage-course-detail', 'manage-stats', 'courses', 'course', 'lesson',
        'manage-course-learners', 'manage-course-weak-words', 'manage-learner-progress', 'manage-learner-attempt',
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    );

  const reloadIfUnconfirmed = (error: unknown) => {
    if (!(error instanceof ConnectionError)) return;
    setUnconfirmedSince(Date.now());
    void refreshAll();
  };
  const showSuccess = (text: string) => setFeedback({ text, isError: false });
  const showWriteError = (error: unknown, fallback: string) => {
    setFeedback({ text: getUserErrorMessage(error, fallback), isError: true });
    reloadIfUnconfirmed(error);
  };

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
      showSuccess('Đã lưu thông tin khóa học.');
    },
  });

  const publishCourseMut = useMutation({
    mutationFn: (id: string) => apiClient.togglePublishCourse(id),
    onSuccess: async (updated) => {
      showSuccess(
        updated.status === 'Published'
          ? `Đã xuất bản khóa "${updated.title}" cho người học!`
          : `Đã chuyển khóa "${updated.title}" về trạng thái Nháp.`
      );
      await refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể đổi trạng thái xuất bản.'),
  });

  const deleteCourseMut = useMutation({
    mutationFn: (id: string) => apiClient.deleteCourse(id),
    onSuccess: (_, deletedId) => {
      setSelectedCourseId((currentId) => (currentId === deletedId ? null : currentId));
      showSuccess('Đã xóa khóa học.');
      return refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể xóa khóa học.'),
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
    onError: (error) => showWriteError(error, 'Không thể thêm chương.'),
  });

  const updateChapterMut = useMutation({
    mutationFn: ({ id, ...input }: UpsertChapterInput & { id: string }) =>
      apiClient.updateChapter(id, { ...input, title: input.title.trim() }),
    onSuccess: () => {
      setChapterEdit(null);
      showSuccess('Đã lưu chương.');
      refreshAll();
    },
  });

  const deleteChapterMut = useMutation({
    mutationFn: (chapterId: string) => apiClient.deleteChapter(chapterId),
    onSuccess: () => refreshAll(),
    onError: (error) => showWriteError(error, 'Không thể xóa chương.'),
  });

  const saveLessonMut = useMutation({
    mutationFn: () => apiClient.upsertLesson(editingLessonId, lessonForm),
    onSuccess: () => {
      setLessonModalOpen(false);
      refreshAll();
      showSuccess('Đã lưu bài học.');
    },
    onError: (error) => {
      if (!editingLessonId) reloadIfUnconfirmed(error);
    },
  });

  const deleteLessonMut = useMutation({
    mutationFn: (lessonId: string) => apiClient.deleteLesson(lessonId),
    onSuccess: () => refreshAll(),
    onError: (error) => showWriteError(error, 'Không thể xóa bài học.'),
  });

  const openNewCourseModal = () => {
    saveCourseMut.reset();
    setEditingCourse(null);
    setCourseForm({
      title: '',
      slug: '',
      description: '',
      level: 'Beginner',
      orderIndex: (courses?.length ?? 0) + 1,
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
    } catch (error) {
      setFeedback({ text: getUserErrorMessage(error, 'Không thể tải nội dung bài học.'), isError: true });
    }
  };

  // The dialog covers the page, so it says itself which lessons there are now.
  const isNewLessonBlocked = !editingLessonId && isContentUnconfirmed;
  const chapterLessons = selectedCourse?.chapters.find((ch) => ch.id === lessonForm.chapterId)?.lessons;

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
            Khóa học{courses && ` (${courses.length})`}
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
        <div
          className={cn(
            'px-4 py-3 rounded-xl border text-sm flex items-center justify-between',
            feedback.isError
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
              : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200'
          )}
        >
          <span role={feedback.isError ? 'alert' : 'status'}>{feedback.text}</span>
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
              <QueryStatus
                query={coursesQuery}
                loading="Đang tải khóa học quản lý..."
                fallback="Không tải được danh sách khóa học quản lý."
              />
              {courses && (courses.length === 0 ? (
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
                        disabled={publishCourseMut.isPending || deleteCourseMut.isPending || isListUnconfirmed}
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
                        disabled={deleteCourseMut.isPending || publishCourseMut.isPending || isListUnconfirmed}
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
              ))}
            </div>
          </div>

          {/* Right Panel: Selected Course Chapters & Lessons */}
          <div className="lg:col-span-7 space-y-4">
            {selectedCourseId ? (
              <QueryStatus
                query={selectedCourseQuery}
                loading="Đang tải nội dung khóa học..."
                fallback="Không thể tải nội dung khóa học."
              />
            ) : (
              <Card className="p-12 text-center text-sm text-slate-500">
                Chọn một khóa học ở cột bên trái để biên tập Chương và Bài học Markdown.
              </Card>
            )}
            {selectedCourse && (
              <Card className="p-5 sm:p-6 space-y-5">
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Biên tập cấu trúc mục lục
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 break-words">
                      {selectedCourse.title}
                    </h2>
                  </div>
                  <Link
                    to={`/manage/courses/${selectedCourse.id}/progress`}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  >
                    <Users className="w-4 h-4" /> Tiến độ lớp
                  </Link>
                </div>

                {/* Add Chapter Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newChapterTitle.trim() && !addChapterMut.isPending && !isContentUnconfirmed) {
                      addChapterMut.mutate(selectedCourse);
                    }
                  }}
                  className="flex gap-2"
                >
                  <Input
                    placeholder="Tên chương mới (VD: Chương 4: Đệ quy & Quay lui)..."
                    value={newChapterTitle}
                    onChange={(e) => setNewChapterTitle(e.target.value)}
                  />
                  <Button
                    type="submit"
                    disabled={!newChapterTitle.trim() || addChapterMut.isPending || isContentUnconfirmed}
                  >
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
                            disabled={deleteChapterMut.isPending || isContentUnconfirmed}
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
                                  disabled={deleteLessonMut.isPending || isContentUnconfirmed}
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
              </Card>
            )}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(chapterEdit)}
        onClose={() => setChapterEdit(null)}
        title="Chỉnh sửa chương"
        maxWidth="max-w-md"
        isBusy={updateChapterMut.isPending}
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
        isBusy={saveCourseMut.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!saveCourseMut.isPending) saveCourseMut.mutate();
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
              {languagesQuery.error && (
                <div className="mt-1">
                  <QueryStatus query={languagesQuery} loading="" fallback="Không tải được danh sách ngôn ngữ." />
                </div>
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
        onClose={() => setLessonModalOpen(false)}
        title={editingLessonId ? 'Biên tập bài học Markdown' : 'Thêm bài học mới'}
        maxWidth="max-w-5xl"
        isBusy={saveLessonMut.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!saveLessonMut.isPending && !isNewLessonBlocked) saveLessonMut.mutate();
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

          {isNewLessonBlocked ? (
            selectedCourseQuery.error ? (
              <QueryStatus query={selectedCourseQuery} loading="" fallback="Không tải lại được danh sách bài học." />
            ) : (
              <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
                Đang tải lại danh sách bài học để kiểm tra...
              </p>
            )
          ) : (
            !editingLessonId &&
            saveLessonMut.error instanceof ConnectionError && (
              <p role="status" className="text-sm text-slate-600 dark:text-slate-300 break-words">
                {chapterLessons?.length
                  ? `Chương này đang có: ${chapterLessons.map((l) => l.title).join(', ')}. Nếu đã có bài vừa soạn thì đóng cửa sổ này.`
                  : 'Chương này chưa có bài nào, bạn có thể lưu lại.'}
              </p>
            )
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLessonModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saveLessonMut.isPending || isNewLessonBlocked}>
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
            showSuccess(message);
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
            showSuccess(message);
            void refreshAll();
          }}
        />
      )}
    </div>
  );
}
