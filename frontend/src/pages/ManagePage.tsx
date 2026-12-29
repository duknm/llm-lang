// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lỗi slug mất khi tên khóa điền lại slug hợp lệ
// 2026-12-29: gõ slug tự do, chỉ làm sạch khi rời ô và khi lưu
// 2026-12-28: nhớ khóa đang nhập từ file, để cửa sổ nhập không tự bật ở khóa khác
// 2026-12-28: thêm nút "Nhập từ file" cho từng khóa
// 2026-12-28: gợi ý nhãn kỳ thi có "Thi vào 10"
// 2026-12-25: luôn hỏi trước khi gửi Công khai lúc sửa khóa; tạo khóa luôn gửi chế độ đã chọn; không báo đỏ nhầm với API cũ
// 2026-12-25: chọn Công khai / Riêng tư cho khóa học và kiểm tra lại sau khi lưu; khung mã mời; nhãn Riêng tư
// 2026-12-24: chỉ nhắc mất thẻ ôn khi có bài học, và nói có điều kiện
// 2026-12-24: câu hỏi trước khi xóa khóa, chương, bài nói rõ thẻ ôn của người học cũng mất; làm mới số liệu Ôn tập
// 2026-12-24: hàng nút của hộp thoại khóa học tự xuống dòng
// 2026-12-24: màu theo vai trò, câu báo có icon, mèo khi chưa có khóa; placeholder và bài mẫu về ngoại ngữ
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
  FileUp,
  FolderPlus,
  Languages,
  ListChecks,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { ApiError, ConnectionError, apiClient, getUserErrorMessage, isAccessLost } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { ChapterImportDialog } from '@/components/ChapterImportDialog';
import { InviteCodePanel } from '@/components/InviteCodePanel';
import { LessonWordsEditor } from '@/components/LessonWordsEditor';
import { ManageStatsView } from '@/components/ManageStatsView';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { EmptyCard } from '@/components/EmptyCard';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuizEditor } from '@/components/QuizEditor';
import { StatusText } from '@/components/StatusText';
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import { refreshCourseData } from '@/lib/courseCache';
import { cn, slugify } from '@/lib/utils';
import type {
  CourseLevel,
  CourseSummary,
  CourseVisibility,
  UpsertChapterInput,
  UpsertCourseInput,
  UpsertLessonInput,
} from '@/types/api';

/** Suggestions only: any text is allowed. */
const TRACK_SUGGESTIONS = ['HSK', 'TOCFL', 'TOEIC', 'IELTS', 'Thi vào 10'];

const CARDS_LOST = ' Nếu người học đã thêm từ trong đó vào Ôn tập, thẻ ôn cũng mất, không lấy lại được.';

const VISIBILITIES: Record<CourseVisibility, { label: string; explanation: string }> = {
  Public: { label: 'Công khai', explanation: 'Khi khóa đã xuất bản, ai cũng thấy và tự đăng ký học được.' },
  Private: { label: 'Riêng tư', explanation: 'Chỉ người có mã mời mới vào được. Người khác không thấy khóa này.' },
};

/**
 * What to say after a course was saved. The API may be older than this page: it then ignores the visibility, and
 * everyone can see the course.
 * @param sent the visibility in the request, if it was sent
 * @param before the one the form was opened with; undefined for a new course
 */
function describeSave(saved: CourseSummary, sent?: CourseVisibility, before?: CourseVisibility) {
  if (sent === 'Private' && saved.visibility !== 'Private') {
    const advice =
      saved.status === 'Draft'
        ? 'Hãy giữ khóa ở Nháp, đừng xuất bản, và thử lại sau vài phút.'
        : 'Ai cũng có thể thấy khóa này. Hãy chuyển khóa về Nháp ngay, và thử lại sau vài phút.';
    return { text: `Đã lưu thông tin, nhưng khóa CHƯA thành Riêng tư. ${advice}`, isError: true };
  }
  // An older API leaves the field out: then only a course that was private is not public now.
  if (sent === 'Public' && saved.visibility !== 'Public' && (saved.visibility || before === 'Private')) {
    return { text: 'Đã lưu thông tin, nhưng chưa đổi được khóa sang Công khai. Hãy thử lại sau vài phút.', isError: true };
  }
  if (!sent && before && saved.visibility && saved.visibility !== before) {
    const { label } = VISIBILITIES[saved.visibility];
    return { text: `Đã lưu. Chế độ của khóa vừa được đổi ở nơi khác, hiện là ${label}.`, isError: false };
  }
  return { text: 'Đã lưu thông tin khóa học.', isError: false };
}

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
    visibility: 'Public',
  });
  /** A save that changed the visibility got no answer: from then on the form always says which one it wants. */
  const [isVisibilityUnsure, setIsVisibilityUnsure] = useState(false);
  /** Nothing was left of the slug that was typed. */
  const [isSlugEmpty, setIsSlugEmpty] = useState(false);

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

  /** The course, not only whether: that course may become unavailable, and another one be selected. */
  const [importCourseId, setImportCourseId] = useState<string | null>(null);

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

  const refreshAll = () => refreshCourseData(queryClient);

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
    mutationFn: (input: UpsertCourseInput) =>
      editingCourse
        ? apiClient.updateCourse(editingCourse.id, input)
        : apiClient.createCourse(input),
    onSuccess: (saved, input) => {
      refreshAll();
      setCourseModalOpen(false);
      setSelectedCourseId(saved.id);
      setFeedback(describeSave(saved, input.visibility, editingCourse?.visibility));
    },
    onError: (error, input) => {
      if (error instanceof ConnectionError && input.visibility) setIsVisibilityUnsure(true);
    },
  });

  // Courses without the field come from an API that would ignore the choice. Without any course nobody knows yet: a new
  // course is a draft, and what the API made of it is checked after saving.
  const canChooseVisibility = editingCourse
    ? editingCourse.visibility !== undefined
    : !courses?.length || courses.some((c) => c.visibility !== undefined);

  /**
   * Cleans what was typed as the slug and returns it, empty when nothing is left. One that was not changed stays as it
   * is: older courses may have capital letters in it, and a new slug breaks their links.
   */
  const cleanSlug = () => {
    const slug = courseForm.slug === editingCourse?.slug ? courseForm.slug : slugify(courseForm.slug);
    setCourseForm((prev) => ({ ...prev, slug }));
    setIsSlugEmpty(courseForm.slug !== '' && slug === '');
    return slug;
  };

  const saveCourse = () => {
    const slug = cleanSlug();
    if (!slug) return;
    // A new course always says what was chosen, also when the choice went away meanwhile: describeSave checks the answer.
    // Otherwise sent only when it was changed here: a page opened long ago must not make a course public that is private
    // by now.
    const isSent =
      !editingCourse ||
      (canChooseVisibility && (isVisibilityUnsure || courseForm.visibility !== editingCourse.visibility));
    const input = { ...courseForm, slug, visibility: isSent ? courseForm.visibility : undefined };
    // Also when the form was opened with a public course: a save without an answer may have made it private. So the
    // question does not say what the course is now.
    if (
      editingCourse &&
      input.visibility === 'Public' &&
      !window.confirm(
        `Đặt "${editingCourse.title}" ở chế độ Công khai? Ai cũng sẽ thấy khóa này${
          editingCourse.status === 'Draft' ? ' khi khóa được xuất bản' : ''
        } và tự đăng ký học được, không cần mã mời.`
      )
    ) {
      return;
    }
    saveCourseMut.mutate(input);
  };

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
      visibility: 'Public',
    });
    setIsVisibilityUnsure(false);
    setIsSlugEmpty(false);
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
      visibility: c.visibility,
    });
    setIsVisibilityUnsure(false);
    setIsSlugEmpty(false);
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
          <h1 className="text-2xl font-bold text-ink">Khu quản lý nội dung</h1>
          <p className="text-sm text-ink-muted mt-1">
            {user?.role === 'Admin'
              ? 'Chế độ Quản trị (Admin): Bạn đang thấy và có quyền chỉnh sửa nội dung của mọi Tác giả.'
              : 'Chế độ Tác giả (Author): Quản lý các khóa học và bài giảng do bạn biên soạn.'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setActiveTab('courses')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'courses'
                ? 'bg-accent text-on-accent'
                : 'text-ink-soft hover:bg-raised'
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
                ? 'bg-accent text-on-accent'
                : 'text-ink-soft hover:bg-raised'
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
              ? 'bg-danger-soft border-danger-line text-danger'
              : 'bg-success-soft border-success-line text-success'
          )}
        >
          <StatusText tone={feedback.isError ? 'danger' : 'success'} role={feedback.isError ? 'alert' : 'status'}>
            {feedback.text}
          </StatusText>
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
              <h2 className="text-base font-bold text-ink">Danh sách khóa học</h2>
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
                <EmptyCard pose="sleepy">Chưa có khóa học nào. Bấm "Tạo khóa học" để bắt đầu.</EmptyCard>
              ) : (
                courses.map((c) => {
                const selected = c.id === selectedCourseId;
                return (
                  <Card
                    key={c.id}
                    onClick={() => setSelectedCourseId(c.id)}
                    className={`p-4 cursor-pointer transition-all ${
                      selected
                        ? 'border-accent-text ring-1 ring-accent-text'
                        : 'hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              c.status === 'Published'
                                ? 'bg-success-soft text-success'
                                : 'bg-warning-soft text-warning'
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
                          <PrivateBadge course={c} />
                        </div>
                        <h3 className="font-bold text-ink mt-1.5">{c.title}</h3>
                        <p className="text-xs text-ink-muted mt-0.5">
                          /{c.slug} · {c.chapterCount} chương · {c.lessonCount} bài · Tác giả: {c.ownerName}
                        </p>
                      </div>
                    </div>

                    <div
                      className="mt-3 pt-3 border-t border-line flex flex-wrap items-center gap-2"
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
                        className="text-danger hover:text-danger"
                        onClick={() => {
                          if (window.confirm(`Xóa khóa học "${c.title}"?${c.lessonCount > 0 ? CARDS_LOST : ''}`)) {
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
              <Card className="p-12 text-center text-sm text-ink-muted">
                Chọn một khóa học ở cột bên trái để biên tập Chương và Bài học Markdown.
              </Card>
            )}
            {selectedCourse && (
              <Card className="p-5 sm:p-6 space-y-5">
                <div className="pb-4 border-b border-line flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wider text-accent-text">
                      Biên tập cấu trúc mục lục
                    </div>
                    <h2 className="text-xl font-bold text-ink mt-0.5 break-words">
                      {selectedCourse.title}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setImportCourseId(selectedCourse.id)}>
                      <FileUp className="w-4 h-4" /> Nhập từ file
                    </Button>
                    <Link
                      to={`/manage/courses/${selectedCourse.id}/progress`}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong px-4 text-sm font-medium text-ink-soft hover:bg-raised"
                    >
                      <Users className="w-4 h-4" /> Tiến độ lớp
                    </Link>
                  </div>
                </div>

                {selectedCourse.visibility === 'Private' && (
                  <InviteCodePanel key={selectedCourse.id} course={selectedCourse} />
                )}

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
                    placeholder="Tên chương mới (VD: Chương 1: Chào hỏi)..."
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
                      className="rounded-xl border border-line overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-raised flex flex-wrap items-center justify-between gap-2">
                        <span className="break-words min-w-0 font-semibold text-sm text-ink">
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
                                  '# Tiêu đề bài học\n\nGiải thích mẫu câu bằng **Markdown**.\n\n## Ví dụ\n\n| Câu | Nghĩa |\n| --- | --- |\n| Nice to meet you. | Rất vui được gặp bạn. |',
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
                            className="text-danger hover:text-danger"
                            onClick={() => {
                              const question = ch.lessons.length > 0
                                ? `Xóa "${ch.title}" và các bài học bên trong?${CARDS_LOST}`
                                : `Xóa "${ch.title}"?`;
                              if (window.confirm(question)) {
                                deleteChapterMut.mutate(ch.id);
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="divide-y divide-line">
                        {ch.lessons.length === 0 ? (
                          <div className="px-4 py-4 text-xs text-ink-muted text-center">
                            Chưa có bài học nào trong chương này.
                          </div>
                        ) : (
                          ch.lessons.map((l) => (
                            <div
                              key={l.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                            >
                              <div>
                                <div className="font-medium text-ink">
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
                                  className="text-danger hover:text-danger"
                                  onClick={() => {
                                    if (window.confirm(`Xóa bài học "${l.title}"?${CARDS_LOST}`)) {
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
              <StatusText tone="danger" role="alert">{updateChapterMut.error.message}</StatusText>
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
            if (!saveCourseMut.isPending) saveCourse();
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
                const slug = editingCourse ? null : slugify(title);
                if (slug) setIsSlugEmpty(false);
                setCourseForm((prev) => ({ ...prev, title, slug: slug ?? prev.slug }));
              }}
              placeholder="VD: Tiếng Trung cho người mới bắt đầu"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="course-slug" className="block text-xs font-semibold mb-1">Đường dẫn (Slug)</label>
              <Input
                id="course-slug"
                required
                aria-describedby={isSlugEmpty ? 'course-slug-error' : undefined}
                value={courseForm.slug}
                onChange={(e) => {
                  const slug = e.target.value;
                  setIsSlugEmpty(false);
                  setCourseForm((prev) => ({ ...prev, slug }));
                }}
                onBlur={cleanSlug}
              />
              {isSlugEmpty && (
                <StatusText id="course-slug-error" tone="danger" role="alert" className="mt-1">
                  Đường dẫn cần có ít nhất một chữ cái không dấu hoặc chữ số.
                </StatusText>
              )}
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

          {canChooseVisibility && (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-semibold">Ai vào được khóa học</legend>
              {(Object.keys(VISIBILITIES) as CourseVisibility[]).map((visibility) => (
                <label
                  key={visibility}
                  className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-3 text-sm has-[:checked]:border-accent-text has-[:checked]:bg-accent-soft"
                >
                  <input
                    type="radio"
                    name="course-visibility"
                    className="mt-1 shrink-0"
                    checked={courseForm.visibility === visibility}
                    onChange={() => setCourseForm((prev) => ({ ...prev, visibility }))}
                  />
                  <span>
                    <span className="block font-semibold text-ink">{VISIBILITIES[visibility].label}</span>
                    <span className="block text-xs text-ink-soft">{VISIBILITIES[visibility].explanation}</span>
                  </span>
                </label>
              ))}
              <div role="status">
                {editingCourse?.visibility === 'Public' && courseForm.visibility === 'Private' && (
                  <StatusText tone="warning">
                    Người đã đăng ký vẫn học tiếp như cũ. Người mới phải có mã mời.
                  </StatusText>
                )}
              </div>
            </fieldset>
          )}

          <label className="flex items-center gap-2 text-xs font-medium text-ink-soft cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(courseForm.sequentialLock)}
              onChange={(e) =>
                setCourseForm((prev) => ({ ...prev, sequentialLock: e.target.checked }))
              }
            />
            Bật chế độ mở khóa tuần tự (phải hoàn thành bài trước mới học được bài tiếp theo)
          </label>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {saveCourseMut.error && (
              <StatusText tone="danger" role="alert">
                {getUserErrorMessage(saveCourseMut.error, 'Không thể lưu khóa học.')}
              </StatusText>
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
              <div className="h-[302px] scroll-p-2 overflow-y-auto p-4 rounded-lg border border-line bg-page">
                <MarkdownRenderer content={lessonForm.contentMarkdown} />
              </div>
            </div>
          </div>

          {saveLessonMut.error && (
            <StatusText tone="danger" role="alert">
              {getUserErrorMessage(saveLessonMut.error, 'Không thể lưu bài học. Vui lòng thử lại.')}
            </StatusText>
          )}

          {isNewLessonBlocked ? (
            selectedCourseQuery.error ? (
              <QueryStatus query={selectedCourseQuery} loading="" fallback="Không tải lại được danh sách bài học." />
            ) : (
              <p role="status" className="text-sm text-ink-soft">
                Đang tải lại danh sách bài học để kiểm tra...
              </p>
            )
          ) : (
            !editingLessonId &&
            saveLessonMut.error instanceof ConnectionError && (
              <p role="status" className="text-sm text-ink-soft break-words">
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

      {selectedCourse && selectedCourse.id === importCourseId && (
        <ChapterImportDialog
          course={selectedCourse}
          courseQuery={selectedCourseQuery}
          isUnconfirmed={isContentUnconfirmed}
          onClose={() => setImportCourseId(null)}
          onError={(error) => {
            reloadIfUnconfirmed(error);
            // It has chapters this page may not show yet.
            if (error instanceof ApiError && error.status === 409) void refreshAll();
          }}
          onDone={(message) => {
            setImportCourseId(null);
            showSuccess(message);
            void refreshAll();
          }}
        />
      )}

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
