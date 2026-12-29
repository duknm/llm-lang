// LỊCH SỬ THAY ĐỔI
// 2026-12-29: menu có thêm Kết quả bài tập
// 2026-12-29: tạo file, thẻ một khóa học ở danh sách của khu Quản lý, thay cho dòng của bảng

import { Link } from 'react-router-dom';
import { ClipboardCheck, ExternalLink, Eye, EyeOff, Globe, KeyRound, Lock, MoreHorizontal, Pencil, Settings, Trash2, Users } from 'lucide-react';
import { ABOVE_COVER, COVERS_CARD, CourseCard } from '@/components/CourseCard';
import { MORE_BUTTON } from '@/components/manage/ChapterPanel';
import { VISIBILITIES } from '@/components/manage/CourseForm';
import { CourseStatus } from '@/components/manage/CourseStatus';
import { useCourseActions } from '@/components/manage/useCourseActions';
import { PopupMenu, popupItemClass } from '@/components/PopupMenu';
import { PrivateBadge } from '@/components/PrivateBadge';
import { Button, buttonClass } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { ManageContext } from '@/pages/manage/ManageArea';
import type { CourseSummary } from '@/types/api';

const action = `h-11 shrink-0 gap-1.5 px-3 md:h-9 ${ABOVE_COVER}`;
/** Three cards in a row on a laptop have no room for it. */
const actionIcon = 'h-4 w-4 2xl:hidden';
const itemIcon = 'h-4 w-4 shrink-0';

export function ManagedCourseCard({
  course,
  manage,
  showsOwner,
  onEdit,
  onShowCode,
  onChange,
}: {
  course: CourseSummary;
  manage: ManageContext;
  showsOwner: boolean;
  onEdit: () => void;
  onShowCode: () => void;
  /** Something is about to change that may take this card off the list, and the focus with it. */
  onChange: () => void;
}) {
  const { isLocked, publishLabel, togglePublish, askToSetVisibility, askToRemove } = useCourseActions(
    course,
    manage.coursesQuery,
    manage
  );
  const base = `/manage/courses/${course.id}`;
  /** Every card has the same buttons. */
  const ofCourse = <span className="sr-only">: {course.title}</span>;
  const PublishIcon = course.status === 'Published' ? EyeOff : Eye;
  const otherVisibility = course.visibility === 'Private' ? 'Public' : 'Private';
  const VisibilityIcon = otherVisibility === 'Private' ? Lock : Globe;
  const publish = () => {
    onChange();
    togglePublish();
  };

  return (
    <CourseCard
      labels={
        <>
          <CourseStatus status={course.status} />
          <PrivateBadge course={course} />
        </>
      }
      title={
        <h2 className="break-words text-lg font-bold text-ink">
          <Link to={base} className={`hover:text-accent-text ${COVERS_CARD}`}>
            {course.title}
          </Link>
        </h2>
      }
      facts={`${course.chapterCount} chương · ${course.lessonCount} bài${showsOwner ? ` · Tác giả: ${course.ownerName}` : ''}`}
    >
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        <Link to={base} className={buttonClass('primary', 'md', action)}>
          <Pencil aria-hidden="true" className={actionIcon} /> Soạn bài{ofCourse}
        </Link>
        <Link to={`${base}/learners`} className={buttonClass('outline', 'md', action)}>
          <Users aria-hidden="true" className={actionIcon} /> Học viên{ofCourse}
        </Link>
        <Button variant="outline" className={cn(action, 'hidden sm:inline-flex')} disabled={isLocked} onClick={publish}>
          {publishLabel}
          {ofCourse}
        </Button>
        <div className="ml-auto">
          <PopupMenu
            label={`Thao tác khác với khóa ${course.title}`}
            trigger={<MoreHorizontal aria-hidden="true" className="h-5 w-5" />}
            triggerClassName={cn(MORE_BUTTON, ABOVE_COVER)}
          >
            {/* On a phone there is no room for it on the card. */}
            <button type="button" disabled={isLocked} onClick={publish} className={popupItemClass('sm:hidden')}>
              <PublishIcon aria-hidden="true" className={itemIcon} /> {publishLabel}
            </button>
            <button type="button" onClick={onEdit} className={popupItemClass()}>
              <Pencil aria-hidden="true" className={itemIcon} /> Sửa thông tin khóa
            </button>
            {/* An older API does not have it. */}
            {course.visibility && (
              <button
                type="button"
                disabled={isLocked}
                onClick={() => {
                  onChange();
                  askToSetVisibility(otherVisibility);
                }}
                className={popupItemClass()}
              >
                <VisibilityIcon aria-hidden="true" className={itemIcon} /> Chuyển sang {VISIBILITIES[otherVisibility].label}
              </button>
            )}
            {course.visibility === 'Private' && (
              <button type="button" onClick={onShowCode} className={popupItemClass()}>
                <KeyRound aria-hidden="true" className={itemIcon} /> Mã mời
              </button>
            )}
            <Link to={`${base}/exercises`} className={popupItemClass()}>
              <ClipboardCheck aria-hidden="true" className={itemIcon} /> Kết quả bài tập
            </Link>
            <Link to={`/courses/${course.slug}`} className={popupItemClass()}>
              <ExternalLink aria-hidden="true" className={itemIcon} /> Xem như người học
            </Link>
            <Link to={`${base}/settings`} className={popupItemClass()}>
              <Settings aria-hidden="true" className={itemIcon} /> Tất cả cài đặt
            </Link>
            <hr className="my-1.5 border-line" />
            <button
              type="button"
              disabled={isLocked}
              onClick={() => {
                onChange();
                askToRemove();
              }}
              className={popupItemClass('text-danger hover:text-danger')}
            >
              <Trash2 aria-hidden="true" className={itemIcon} /> Xóa khóa học
            </button>
          </PopupMenu>
        </div>
      </div>
    </CourseCard>
  );
}
