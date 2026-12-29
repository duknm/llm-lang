// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lời báo đi theo khi thao tác tự chuyển trang; báo cho mục lục khi đang thêm bài
// 2026-12-29: tạo file, tab Nội dung: mục lục bên trái, chương hoặc bài đang chọn bên phải (tách từ ManagePage)

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileUp, FolderPlus } from 'lucide-react';
import { ApiError } from '@/api/client';
import { ChapterImportDialog } from '@/components/ChapterImportDialog';
import { EmptyCard } from '@/components/EmptyCard';
import { ChapterDialog } from '@/components/manage/ChapterDialog';
import { ChapterPanel } from '@/components/manage/ChapterPanel';
import { CourseTree } from '@/components/manage/CourseTree';
import { LessonEditor } from '@/components/manage/LessonEditor';
import { LessonPanel, toLessonTab } from '@/components/manage/LessonPanel';
import { SplitView } from '@/components/SplitView';
import { StatusText } from '@/components/StatusText';
import { Button, buttonClass } from '@/components/ui/primitives';
import { KEEP_FEEDBACK } from '@/pages/manage/ManageArea';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';

/** What is open is in the address: `?lesson=&tab=`, `?chapter=`, `?chapter=&new=1`. */
export function CourseContentPage() {
  const context = useManagedCourse();
  const { course, courseQuery, isUnconfirmed, reloadIfUnconfirmed, refreshAll, showSuccess } = context;
  const { chapters } = course;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [dialog, setDialog] = useState<'chapter' | 'import' | null>(null);

  const lessonId = params.get('lesson');
  const chapterId = lessonId ? null : params.get('chapter');
  const isNewLesson = chapterId !== null && params.get('new') === '1';
  const chapter = lessonId
    ? chapters.find((c) => c.lessons.some((l) => l.id === lessonId))
    : chapterId
      ? chapters.find((c) => c.id === chapterId)
      : chapters[0];
  const lesson = chapter?.lessons.find((l) => l.id === lessonId);

  /** The one place that decides what the right side shows. Another kind of screen goes in here. */
  const renderContent = () => {
    if (chapters.length === 0 && !lessonId && !chapterId) {
      return (
        <EmptyCard pose="sleepy">
          <p>Khóa này chưa có nội dung. Thêm chương đầu tiên, hoặc nhập nhiều chương từ một file.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button size="lg" onClick={() => setDialog('chapter')}>
              <FolderPlus aria-hidden="true" className="h-4 w-4" /> Thêm chương đầu tiên
            </Button>
            <Button size="lg" variant="outline" onClick={() => setDialog('import')}>
              <FileUp aria-hidden="true" className="h-4 w-4" /> Nhập từ file
            </Button>
          </div>
        </EmptyCard>
      );
    }
    if (!chapter) {
      // Something that was just added is not in the course until that is loaded again.
      return courseQuery.isFetching ? (
        <p role="status" className="py-6 text-center text-sm text-ink-muted">Đang tải...</p>
      ) : (
        <StatusText tone="warning" role="status">
          {lessonId ? 'Không tìm thấy bài học này trong khóa.' : 'Không tìm thấy chương này trong khóa.'} Có thể đã bị xóa.
        </StatusText>
      );
    }
    if (lesson) {
      return <LessonPanel key={lesson.id} lesson={lesson} chapter={chapter} tab={toLessonTab(params.get('tab'))} context={context} />;
    }
    if (isNewLesson) {
      return (
        <div className="space-y-4">
          <div>
            <p className="break-words text-xs text-ink-muted">{chapter.title}</p>
            <h2 className="text-xl font-bold text-ink">Thêm bài học</h2>
          </div>
          <LessonEditor
            key={chapter.id}
            lesson={null}
            chapter={chapter}
            context={context}
            isTitleFirst
            onClose={() => navigate({ search: `?chapter=${chapter.id}` }, { replace: true })}
            onSaved={(id) =>
              navigate({ search: id ? `?lesson=${id}` : `?chapter=${chapter.id}` }, { replace: true, state: KEEP_FEEDBACK })
            }
          />
        </div>
      );
    }
    return <ChapterPanel key={chapter.id} chapter={chapter} context={context} />;
  };

  return (
    <>
      <SplitView
        listLabel="Mục lục"
        list={
          <CourseTree
            chapters={chapters}
            shownChapterId={chapter?.id}
            openChapterId={chapterId}
            openLessonId={lessonId}
            isAddingLesson={isNewLesson}
            onAddChapter={() => setDialog('chapter')}
            onImport={() => setDialog('import')}
          />
        }
        contentLabel="Nội dung đang chọn"
        contentKey={lessonId ?? `${chapterId}${isNewLesson}`}
        isContentOpen={Boolean(lessonId || chapterId) || chapters.length === 0}
        content={
          <div className="px-4 py-4 sm:px-6 md:py-5">
            {(lessonId || chapterId) && (
              <Link to={{ search: '' }} className={buttonClass('ghost', 'lg', '-ml-3 mb-1 px-3 md:hidden')}>
                <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Mục lục
              </Link>
            )}
            {renderContent()}
          </div>
        }
      />

      {dialog === 'chapter' && (
        <ChapterDialog
          context={context}
          onClose={() => setDialog(null)}
          onSaved={(id) => {
            setDialog(null);
            showSuccess('Đã thêm chương.');
            navigate({ search: `?chapter=${id}` }, { state: KEEP_FEEDBACK });
          }}
        />
      )}
      {dialog === 'import' && (
        <ChapterImportDialog
          course={course}
          courseQuery={courseQuery}
          isUnconfirmed={isUnconfirmed(courseQuery)}
          onClose={() => setDialog(null)}
          onError={(error) => {
            reloadIfUnconfirmed(error);
            // It has chapters this page may not show yet.
            if (error instanceof ApiError && error.status === 409) void refreshAll();
          }}
          onDone={(message) => {
            setDialog(null);
            showSuccess(message);
            void refreshAll();
          }}
        />
      )}
    </>
  );
}
