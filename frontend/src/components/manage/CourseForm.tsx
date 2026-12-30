// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm lựa chọn "Không gắn ngôn ngữ"; "Kỳ thi" thành "Môn hoặc kỳ thi"
// 2026-12-29: cửa sổ khóa học dùng cho cả sửa khóa; tách câu hỏi khi đổi chế độ để thẻ khóa học dùng chung
// 2026-12-29: cửa sổ tạo khóa đã nhập gì thì hỏi trước khi đóng
// 2026-12-29: tạo file, form thông tin khóa học dùng cho cửa sổ tạo khóa và tab Cài đặt (tách từ ManagePage)

import { useEffect, useRef, useState } from 'react';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { ConnectionError, apiClient, getUserErrorMessage } from '@/api/client';
import { QueryStatus } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui/primitives';
import { refreshCourseData } from '@/lib/courseCache';
import { useLeaveGuard } from '@/lib/leaveGuard';
import { slugify } from '@/lib/utils';
import type { Feedback, ManageContext } from '@/pages/manage/ManageArea';
import type { CourseDetail, CourseLevel, CourseSummary, CourseVisibility, UpsertCourseInput } from '@/types/api';

const SAVE_KEY = ['save-course'];

/** Suggestions only: any text is allowed. */
const TRACK_SUGGESTIONS = ['HSK', 'TOCFL', 'TOEIC', 'IELTS', 'Thi vào 10', 'Toán 6', 'Toán 9'];

/** Value of the row for a course without a language. The empty one is the row that asks to choose. */
const NO_LANGUAGE = '-';

/** `languageCode`: null until something is chosen, because empty already is a choice: no language. */
type CourseFormState = Omit<UpsertCourseInput, 'languageCode'> & { languageCode: string | null };

export const VISIBILITIES: Record<CourseVisibility, { label: string; explanation: string }> = {
  Public: { label: 'Công khai', explanation: 'Khi khóa đã xuất bản, ai cũng thấy và tự đăng ký học được.' },
  Private: { label: 'Riêng tư', explanation: 'Chỉ người có mã mời mới vào được. Người khác không thấy khóa này.' },
};

const KEEPS_LEARNERS = 'Người đã đăng ký vẫn học tiếp như cũ. Người mới phải có mã mời.';

/**
 * What to say after a course was saved. The API may be older than this page: it then ignores the visibility, and
 * everyone can see the course.
 * @param sent the visibility in the request, if it was sent
 * @param before the one the form was opened with; undefined for a new course
 */
export function describeSave(saved: CourseSummary, sent?: CourseVisibility, before?: CourseVisibility): Feedback {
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

/** All of a course, as a save needs it. */
export const toForm = (course: CourseSummary): UpsertCourseInput => ({
  title: course.title,
  slug: course.slug,
  description: course.description,
  level: course.level,
  orderIndex: course.orderIndex,
  sequentialLock: Boolean(course.sequentialLock),
  languageCode: course.languageCode ?? '',
  track: course.track ?? '',
  visibility: course.visibility,
});

/**
 * Before a save that sets the visibility. It does not say what the course is now: a save without an answer may have
 * changed that.
 */
export const visibilityQuestion = (course: CourseSummary, visibility: CourseVisibility) =>
  `Đặt "${course.title}" ở chế độ ${VISIBILITIES[visibility].label}? ` +
  (visibility === 'Public'
    ? `Ai cũng sẽ thấy khóa này${course.status === 'Draft' ? ' khi khóa được xuất bản' : ''} và tự đăng ký học được, không cần mã mời.`
    : KEEPS_LEARNERS);

const emptyForm = (orderIndex: number): CourseFormState => ({
  title: '',
  slug: '',
  description: '',
  level: 'Beginner',
  orderIndex,
  sequentialLock: false,
  languageCode: null,
  track: '',
  visibility: 'Public',
});

const isSameForm = (a: CourseFormState, b: CourseFormState) =>
  (Object.keys(b) as (keyof CourseFormState)[]).every((field) => a[field] === b[field]);

/**
 * Creates a course, or edits `course`. Until something is changed, the form follows the course when it is loaded again;
 * from then on it stands still.
 */
export function CourseForm({
  course,
  manage: { courses, languages, languagesQuery, showFeedback },
  onSaved,
  onCancel,
  onHeldChange,
}: {
  course?: CourseSummary;
  manage: ManageContext;
  /** Not called when the form is gone by then. */
  onSaved?: (saved: CourseSummary) => void;
  /** Without it, the form is part of a page: its button only takes the changes back. */
  onCancel?: () => void;
  /** Whether something was typed that is not saved yet. */
  onHeldChange?: (isHeld: boolean) => void;
}) {
  const queryClient = useQueryClient();
  /** `course`: the one the changes started from. */
  const [edit, setEdit] = useState<{ course?: CourseSummary; form: CourseFormState } | null>(null);
  /** A save that changed the visibility got no answer: from then on the form always says which one it wants. */
  const [isVisibilityUnsure, setIsVisibilityUnsure] = useState(false);
  /** Nothing was left of the slug that was typed. */
  const [isSlugEmpty, setIsSlugEmpty] = useState(false);

  const startOf = (from?: CourseSummary): CourseFormState => (from ? toForm(from) : emptyForm((courses?.length ?? 0) + 1));
  const isHeld = edit !== null && (isVisibilityUnsure || !isSameForm(edit.form, startOf(edit.course)));
  const editingCourse = isHeld ? edit.course : course;
  const form = isHeld ? edit.form : startOf(course);
  const change = (changes: Partial<CourseFormState>) =>
    setEdit({ course: editingCourse, form: { ...form, ...changes } });
  const reset = () => {
    setEdit(null);
    setIsVisibilityUnsure(false);
    setIsSlugEmpty(false);
  };

  useEffect(() => onHeldChange?.(isHeld), [isHeld]);
  const release = useLeaveGuard(isHeld, () => 'Thông tin khóa học chưa lưu, rời trang là mất phần vừa sửa. Vẫn rời đi?');

  const save = useMutation({
    mutationKey: SAVE_KEY,
    mutationFn: (input: UpsertCourseInput) =>
      editingCourse ? apiClient.updateCourse(editingCourse.id, input) : apiClient.createCourse(input),
    onSuccess: (saved, input) => {
      // What was saved, right away, or the form would show the old course until it is loaded again. Not as newer data:
      // other parts of the course may still be waiting for that.
      const queryKey = ['manage-course-detail', saved.id];
      queryClient.setQueryData<CourseDetail>(queryKey, (old) => old && { ...old, ...saved, chapters: old.chapters }, {
        updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt,
      });
      void refreshCourseData(queryClient);
      showFeedback(describeSave(saved, input.visibility, editingCourse?.visibility));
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
    const slug = form.slug === editingCourse?.slug ? form.slug : slugify(form.slug);
    if (slug !== form.slug) change({ slug });
    setIsSlugEmpty(form.slug !== '' && slug === '');
    return slug;
  };

  const submit = () => {
    const slug = cleanSlug();
    const { languageCode } = form;
    // The browser does not let a form without a choice through.
    if (!slug || languageCode === null) return;
    // A new course always says what was chosen, also when the choice went away meanwhile: describeSave checks the answer.
    // Otherwise sent only when it was changed here: a page opened long ago must not make a course public that is private
    // by now.
    const isSent =
      !editingCourse || (canChooseVisibility && (isVisibilityUnsure || form.visibility !== editingCourse.visibility));
    const input = { ...form, slug, languageCode, visibility: isSent ? form.visibility : undefined };
    // Also when the form was opened with a public course: a save without an answer may have made it private.
    if (editingCourse && input.visibility === 'Public' && !window.confirm(visibilityQuestion(editingCourse, 'Public'))) return;
    save.mutate(input, {
      onSuccess: (saved) => {
        release();
        reset();
        onSaved?.(saved);
      },
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!save.isPending) submit();
      }}
    >
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <div>
          <label htmlFor="course-title" className="block text-xs font-semibold mb-1">Tên khóa học</label>
          <Input
            id="course-title"
            required
            className="h-11 md:h-9"
            value={form.title}
            onChange={(e) => {
              const title = e.target.value;
              const slug = editingCourse ? null : slugify(title);
              if (slug) setIsSlugEmpty(false);
              change({ title, slug: slug || form.slug });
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
              className="h-11 md:h-9"
              aria-describedby={isSlugEmpty ? 'course-slug-error' : undefined}
              value={form.slug}
              onChange={(e) => {
                setIsSlugEmpty(false);
                change({ slug: e.target.value });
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
            <label htmlFor="course-level" className="block text-xs font-semibold mb-1">Cấp độ</label>
            <Select
              id="course-level"
              className="h-11 md:h-9"
              value={form.level}
              onChange={(e) => change({ level: e.target.value as CourseLevel })}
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
              className="h-11 md:h-9"
              value={form.languageCode === null ? '' : form.languageCode || NO_LANGUAGE}
              onChange={(e) => change({ languageCode: e.target.value === NO_LANGUAGE ? '' : e.target.value })}
            >
              <option value="" disabled>Chọn ngôn ngữ hoặc không gắn</option>
              <option value={NO_LANGUAGE}>Không gắn ngôn ngữ (Toán, môn khác)</option>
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
            <label htmlFor="course-track" className="block text-xs font-semibold mb-1">Môn hoặc kỳ thi (tùy chọn)</label>
            <Input
              id="course-track"
              className="h-11 md:h-9"
              list="course-track-suggestions"
              maxLength={50}
              placeholder="VD: Toán 6, HSK"
              value={form.track ?? ''}
              onChange={(e) => change({ track: e.target.value })}
            />
            <datalist id="course-track-suggestions">
              {TRACK_SUGGESTIONS.map((track) => <option key={track} value={track} />)}
            </datalist>
          </div>
        </div>

        <div>
          <label htmlFor="course-description" className="block text-xs font-semibold mb-1">Mô tả khóa học</label>
          <Textarea
            id="course-description"
            rows={3}
            value={form.description}
            onChange={(e) => change({ description: e.target.value })}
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
                  checked={form.visibility === visibility}
                  onChange={() => change({ visibility })}
                />
                <span>
                  <span className="block font-semibold text-ink">{VISIBILITIES[visibility].label}</span>
                  <span className="block text-xs text-ink-soft">{VISIBILITIES[visibility].explanation}</span>
                </span>
              </label>
            ))}
            <div role="status">
              {editingCourse?.visibility === 'Public' && form.visibility === 'Private' && (
                <StatusText tone="warning">{KEEPS_LEARNERS}</StatusText>
              )}
            </div>
          </fieldset>
        )}

        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-ink-soft md:min-h-0">
          <input
            type="checkbox"
            checked={Boolean(form.sequentialLock)}
            onChange={(e) => change({ sequentialLock: e.target.checked })}
          />
          Bật chế độ mở khóa tuần tự (phải hoàn thành bài trước mới học được bài tiếp theo)
        </label>

        {save.error && (
          <StatusText tone="danger" role="alert">
            {getUserErrorMessage(save.error, 'Không thể lưu khóa học.')}
          </StatusText>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {(onCancel || isHeld) && (
            <Button
              type="button"
              variant="outline"
              className="h-11 md:h-9"
              onClick={() => {
                if (onCancel) return onCancel();
                save.reset();
                reset();
              }}
            >
              {onCancel ? 'Hủy' : 'Bỏ thay đổi'}
            </Button>
          )}
          <Button type="submit" className="h-11 md:h-9">
            {save.isPending ? 'Đang lưu...' : 'Lưu khóa học'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

/** Creates a course, or edits `course`. Mount it to open it. */
export function CourseDialog({
  course,
  manage,
  onClose,
  onSaved,
}: {
  course?: CourseSummary;
  manage: ManageContext;
  onClose: () => void;
  onSaved: (saved: CourseSummary) => void;
}) {
  const isSaving = useIsMutating({ mutationKey: SAVE_KEY }) > 0;
  /** Not state: Escape right after a letter must already know about it. */
  const isHeld = useRef(false);
  const close = () => {
    if (isHeld.current && !window.confirm('Thông tin khóa học chưa lưu, đóng cửa sổ là mất phần vừa nhập. Vẫn đóng?')) return;
    onClose();
  };
  return (
    <Modal open onClose={close} title={course ? 'Sửa thông tin khóa học' : 'Tạo khóa học mới'} maxWidth="max-w-lg" isBusy={isSaving}>
      <CourseForm
        course={course}
        manage={manage}
        onSaved={onSaved}
        onCancel={close}
        onHeldChange={(held) => void (isHeld.current = held)}
      />
    </Modal>
  );
}
