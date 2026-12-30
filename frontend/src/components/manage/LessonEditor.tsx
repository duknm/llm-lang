// LỊCH SỬ THAY ĐỔI
// 2026-12-30: chèn hình bằng nút, dán, kéo thả; không lưu được khi hình chưa tải xong
// 2026-12-29: hủy hoặc lưu ngay sau khi soạn tiếp thì nháp cũ cũng mất
// 2026-12-29: soạn tiếp nháp cũ thì vẫn giữ bản gốc của nó
// 2026-12-29: tạo file, soạn bài giảng ngay trên trang, giữ bản nháp trên máy (tách từ ManagePage)

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { InsertBar } from '@/components/manage/InsertBar';
import { PictureNotices } from '@/components/manage/PictureNotices';
import { SaveCheck } from '@/components/manage/SaveCheck';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Textarea } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { isSameLessonText, lessonDraftKey, readLessonDraft, removeDraft, useLessonDraft } from '@/lib/authorDraft';
import type { DraftStart, LessonText } from '@/lib/authorDraft';
import { useLeaveGuard } from '@/lib/leaveGuard';
import { checkPictures, findPictureProblem, usePictureUploads } from '@/lib/pictureUpload';
import { removePicture } from '@/lib/pictures';
import { cn, formatDateTime } from '@/lib/utils';
import type { CourseContext } from '@/pages/manage/ManageCourseLayout';
import type { ChapterWithLessons, LessonDetail } from '@/types/api';

const NEW_LESSON: LessonText = {
  title: '',
  videoUrl: '',
  contentMarkdown:
    '# Tiêu đề bài học\n\nGiải thích mẫu câu bằng **Markdown**.\n\n## Ví dụ\n\n| Câu | Nghĩa |\n| --- | --- |\n| Nice to meet you. | Rất vui được gặp bạn. |',
};

interface LessonEditorProps {
  /** Null for a new lesson at the end of `chapter`. */
  lesson: LessonDetail | null;
  /** Where the lesson is now. */
  chapter: ChapterWithLessons;
  context: CourseContext;
  /** Starts in the title instead of the text. */
  isTitleFirst: boolean;
  onClose: () => void;
  /** The id of the lesson. Not called when the editor is gone by then. */
  onSaved: (lessonId: string | undefined) => void;
}

function LessonForm({
  lesson,
  chapter,
  context: { courseQuery, isUnconfirmed, reloadIfUnconfirmed, refreshAll, showSuccess },
  isTitleFirst,
  onClose,
  onSaved,
  draftKey,
  server,
  start,
}: LessonEditorProps & {
  draftKey: string;
  /** What the server has. */
  server: LessonText;
  /** What to begin with: the same, or a draft and what that one started from. */
  start: DraftStart<LessonText>;
}) {
  const queryClient = useQueryClient();
  const [text, setText] = useState(start.content);
  const change = (changes: Partial<LessonText>) => setText((prev) => ({ ...prev, ...changes }));
  /** Below `xl` there is only room for one of the two. */
  const [isPreviewing, setIsPreviewing] = useState(false);

  const pictures = usePictureUploads(text.contentMarkdown, (path) =>
    setText((prev) => ({ ...prev, contentMarkdown: removePicture(prev.contentMarkdown, path) }))
  );
  const pictureProblem = findPictureProblem(text.contentMarkdown);

  const draft = useLessonDraft(draftKey, server, start, text);
  const release = useLeaveGuard(draft.isChanged, () => {
    const lostPicture = pictures.isBlocking ? ' Hình chưa tải xong thì có thể phải chèn lại.' : '';
    return draft.flush()
      ? `Bài giảng chưa lưu. Bản nháp được giữ trên máy này, mở lại bài để soạn tiếp.${lostPicture} Rời đi?`
      : 'Bài giảng chưa lưu và trình duyệt không giữ được bản nháp: rời trang là mất phần vừa soạn. Vẫn rời đi?';
  });

  const save = useMutation({
    mutationFn: async () => {
      await checkPictures({ content: [text.contentMarkdown] }, server.contentMarkdown);
      return apiClient.upsertLesson(lesson?.id ?? null, {
        ...text,
        // As they are now, not when the editor was opened: the chapter may have changed since.
        chapterId: chapter.id,
        orderIndex:
          chapter.lessons.find((l) => l.id === lesson?.id)?.orderIndex ??
          lesson?.orderIndex ??
          Math.max(0, ...chapter.lessons.map((l) => l.orderIndex)) + 1,
      });
    },
    onSuccess: () => {
      draft.remove();
      // Right away, or the old text would show until the lesson is loaded again.
      if (lesson) queryClient.setQueryData<LessonDetail>(['lesson', lesson.id], (old) => old && { ...old, ...text });
      void refreshAll();
      showSuccess('Đã lưu bài học.');
    },
    onError: (error) => {
      if (!lesson) reloadIfUnconfirmed(error);
    },
  });
  // Pressed again too early, it would add the same lesson twice.
  const isBlocked = !lesson && isUnconfirmed(courseQuery);

  return (
    <form
      aria-label={lesson ? 'Sửa bài giảng' : 'Thêm bài học'}
      onSubmit={(e) => {
        e.preventDefault();
        if (save.isPending || isBlocked || pictures.isBlocking) return;
        save.mutate(undefined, {
          onSuccess: (created) => {
            release();
            onSaved(lesson?.id ?? created?.id);
          },
        });
      }}
    >
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <div className="grid gap-3 lg:grid-cols-2">
          <div>
            <label htmlFor="lesson-title" className="mb-1 block text-xs font-semibold">Tiêu đề bài học</label>
            <Input
              id="lesson-title"
              required
              autoFocus={isTitleFirst}
              className="h-11 md:h-9"
              value={text.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="lesson-video" className="mb-1 block text-xs font-semibold">Link YouTube (tùy chọn)</label>
            <Input
              id="lesson-video"
              className="h-11 md:h-9"
              placeholder="https://www.youtube.com/watch?v=..."
              value={text.videoUrl}
              onChange={(e) => change({ videoUrl: e.target.value })}
            />
          </div>
        </div>

        <div role="group" aria-label="Ô soạn hay phần xem trước" className="inline-flex rounded-lg border border-line p-1 xl:hidden">
          {[false, true].map((isPreview) => (
            <Button
              key={String(isPreview)}
              type="button"
              variant={isPreviewing === isPreview ? 'secondary' : 'ghost'}
              className="h-11 md:h-8"
              aria-pressed={isPreviewing === isPreview}
              onClick={() => setIsPreviewing(isPreview)}
            >
              {isPreview ? 'Xem trước' : 'Soạn'}
            </Button>
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className={cn('flex min-w-0 flex-wrap items-center gap-x-2 xl:flex', isPreviewing && 'hidden')}>
            <label htmlFor="lesson-content" className="mr-auto text-xs font-semibold">Soạn thảo Markdown</label>
            <InsertBar pictures={pictures} isSticky={false} />
            <Textarea
              id="lesson-content"
              data-takes-inserts
              aria-describedby={pictureProblem ? 'lesson-picture-problem' : undefined}
              autoFocus={!isTitleFirst}
              className="h-[max(20rem,calc(100dvh-28rem))] font-mono text-sm"
              value={text.contentMarkdown}
              onChange={(e) => change({ contentMarkdown: e.target.value })}
            />
          </div>
          <section aria-label="Xem trước" className={cn('min-w-0 xl:block', !isPreviewing && 'hidden')}>
            {/* As high as the button on the other side. */}
            <h3 className="flex min-h-11 items-center text-xs font-semibold">Người học sẽ thấy</h3>
            <div tabIndex={0} role="region" aria-label="Nội dung xem trước" className="h-[max(20rem,calc(100dvh-28rem))] scroll-p-2 overflow-y-auto rounded-lg border border-line bg-surface px-4 py-1">
              <MarkdownRenderer content={text.contentMarkdown} />
            </div>
          </section>
        </div>

        {pictureProblem && <StatusText id="lesson-picture-problem" tone="warning">{pictureProblem}</StatusText>}
        <PictureNotices pictures={pictures} text={text.contentMarkdown} />
        {!draft.isKept && (
          <StatusText tone="warning" role="status">
            Trình duyệt không giữ được bản nháp (bộ nhớ bị chặn hoặc đã đầy). Hãy lưu trước khi rời trang.
          </StatusText>
        )}
        {save.error && (
          <StatusText tone="danger" role="alert">
            {getUserErrorMessage(save.error, 'Không thể lưu bài học. Vui lòng thử lại.')}
          </StatusText>
        )}
        {!lesson && (
          <SaveCheck error={save.error} isUnconfirmed={isBlocked} courseQuery={courseQuery}>
            {chapter.lessons.length > 0
              ? `Chương này đang có: ${chapter.lessons.map((l) => l.title).join(', ')}. Nếu đã có bài vừa soạn thì bấm "Hủy".`
              : 'Chương này chưa có bài nào, bạn có thể lưu lại.'}
          </SaveCheck>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 md:h-9"
            onClick={() => {
              if (draft.isChanged && !window.confirm('Bỏ phần vừa soạn? Bản nháp trên máy cũng bị xóa.')) return;
              draft.remove();
              release();
              onClose();
            }}
          >
            Hủy
          </Button>
          <Button type="submit" className="h-11 md:h-9" disabled={isBlocked || pictures.isBlocking}>
            {save.isPending ? 'Đang lưu...' : 'Lưu bài học'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

/** Edits a lesson in place, or writes a new one. Asks first when there is a draft from before. Mount it to open it. */
export function LessonEditor(props: LessonEditorProps) {
  const { lesson, chapter, onClose } = props;
  const { user } = useAuth();
  // All of the moment the editor was opened: from then on, what is loaded or who is logged in changes nothing here.
  const [draftKey] = useState(() => lessonDraftKey(user!.id, lesson?.id ?? `new-${chapter.id}`));
  const [server] = useState<LessonText>(() =>
    lesson
      ? { title: lesson.title, videoUrl: lesson.videoUrl ?? '', contentMarkdown: lesson.contentMarkdown }
      : NEW_LESSON
  );
  const [start, setStart] = useState<DraftStart<LessonText>>({ base: server, content: server });
  const [found, setFound] = useState(() => {
    const draft = readLessonDraft(draftKey);
    if (!draft || !isSameLessonText(draft.content, server)) return draft;
    // It was saved after all, only the answer got lost.
    removeDraft(draftKey);
    return null;
  });

  if (!found) return <LessonForm {...props} draftKey={draftKey} server={server} start={start} />;

  const hasSameTitle =
    !lesson && chapter.lessons.some((l) => found.content.title.trim() && l.title === found.content.title.trim());
  return (
    <section aria-label="Bản nháp chưa lưu" className="max-w-xl space-y-3 rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-ink">
        {lesson ? 'Bài này' : 'Chương này'} có bản nháp chưa lưu trên máy này, soạn lúc{' '}
        {formatDateTime(new Date(found.savedAt).toISOString())}.
        {!lesson && found.content.title && ` Tên bài: ${found.content.title}.`}
      </p>
      {lesson && !isSameLessonText(found.base, server) && (
        <StatusText tone="warning">
          Bài đã được sửa ở nơi khác sau khi bạn soạn nháp. Soạn tiếp rồi lưu sẽ ghi đè bản mới đó.
        </StatusText>
      )}
      {hasSameTitle && (
        <StatusText tone="warning">Chương đã có một bài cùng tên: có thể bản nháp này đã được lưu rồi.</StatusText>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          autoFocus
          className="h-11 md:h-9"
          onClick={() => {
            setStart(found);
            setFound(null);
          }}
        >
          Soạn tiếp
        </Button>
        <Button
          variant="outline"
          className="h-11 md:h-9"
          onClick={() => {
            removeDraft(draftKey);
            setFound(null);
          }}
        >
          Bỏ
        </Button>
        <Button variant="ghost" className="h-11 md:h-9" onClick={onClose}>
          Để sau
        </Button>
      </div>
    </section>
  );
}
