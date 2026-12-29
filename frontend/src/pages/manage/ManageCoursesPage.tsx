// LỊCH SỬ THAY ĐỔI
// 2026-12-29: mỗi khóa một thẻ có sẵn các thao tác, thay cho bảng; thêm bộ lọc giữ trên địa chỉ trang
// 2026-12-29: lời báo đã tạo khóa đi theo sang khóa đó
// 2026-12-29: tạo file, bảng mọi khóa học đang quản lý (tách từ ManagePage)

import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { CourseGrid } from '@/components/CourseCard';
import { EmptyCard } from '@/components/EmptyCard';
import { InviteCodePanel } from '@/components/InviteCodePanel';
import { CourseDialog, VISIBILITIES } from '@/components/manage/CourseForm';
import { STATUS_LABELS } from '@/components/manage/CourseStatus';
import { ManagedCourseCard } from '@/components/manage/ManagedCourseCard';
import { ManageStatsView } from '@/components/ManageStatsView';
import { QueryStatus } from '@/components/QueryStatus';
import { Button, Input, Modal, Select } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { NO_FILTER, courseFilterParams, filterCourses, isFiltering, readCourseFilter } from '@/lib/courseFilter';
import type { CourseFilter } from '@/lib/courseFilter';
import { KEEP_FEEDBACK, useManage } from '@/pages/manage/ManageArea';
import type { CourseSummary } from '@/types/api';

type OpenDialog = { kind: 'new' } | { kind: 'edit' | 'code'; course: CourseSummary };

/**
 * The filter, also kept in the address: Back from a course finds it again. What is typed does not wait for the address,
 * which changes a moment later: the letters would jump.
 */
function useCourseFilter() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState(() => readCourseFilter(params));
  const { key } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType === 'POP') setFilter(readCourseFilter(params));
  }, [key]);

  const change = (changes: Partial<CourseFilter>) => {
    const next = { ...filter, ...changes };
    setFilter(next);
    setParams(courseFilterParams(next), { replace: true, preventScrollReset: true });
  };
  return [filter, change] as const;
}

export function ManageCoursesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const manage = useManage();
  const { courses, coursesQuery } = manage;
  const [filter, changeFilter] = useCourseFilter();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** The course that was changed last. */
  const changedId = useRef<string | null>(null);
  const isAdmin = user?.role === 'Admin';

  const isEmpty = courses?.length === 0;
  const isFiltered = isFiltering(filter);
  const shown = courses && filterCourses(courses, filter, isAdmin);
  const close = () => setDialog(null);
  /** As it is now. The one from before when it is gone: without a course the form would create a new one. */
  const openCourse =
    dialog && dialog.kind !== 'new' ? courses?.find(({ id }) => id === dialog.course.id) ?? dialog.course : undefined;

  // A card that is deleted, or does not match the filter any more, takes the focus with it. Unless it is elsewhere by now.
  useEffect(() => {
    if (!changedId.current || !shown || shown.some(({ id }) => id === changedId.current)) return;
    if (document.activeElement !== document.body) return;
    changedId.current = null;
    headingRef.current?.focus();
  });

  const createButton = (
    <Button size="lg" onClick={() => setDialog({ kind: 'new' })}>
      <Plus aria-hidden="true" className="h-4 w-4" /> Tạo khóa học
    </Button>
  );

  return (
    <div className="w-full max-w-[95rem] space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-ink">
          Quản lý khóa học
        </h1>
        {!isEmpty && createButton}
      </div>
      <ManageStatsView />

      {courses && !isEmpty && (
        <div className="flex flex-wrap items-center gap-x-2.5">
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <Input
                type="search"
                aria-label="Tìm khóa học"
                placeholder={isAdmin ? 'Tìm tên khóa hoặc tác giả...' : 'Tìm tên khóa học...'}
                className="h-11 pl-9 md:h-9"
                value={filter.text}
                onChange={(e) => changeFilter({ text: e.target.value })}
              />
            </div>
            <Select
              aria-label="Trạng thái"
              className="h-11 w-auto min-w-0 flex-1 sm:w-44 sm:flex-none md:h-9"
              value={filter.status}
              onChange={(e) => changeFilter({ status: e.target.value as CourseFilter['status'] })}
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(STATUS_LABELS).map(([status, label]) => (
                <option key={status} value={status}>{label}</option>
              ))}
            </Select>
            <Select
              aria-label="Chế độ"
              className="h-11 w-auto min-w-0 flex-1 sm:w-44 sm:flex-none md:h-9"
              value={filter.visibility}
              onChange={(e) => changeFilter({ visibility: e.target.value as CourseFilter['visibility'] })}
            >
              <option value="">Mọi chế độ</option>
              {Object.entries(VISIBILITIES).map(([visibility, { label }]) => (
                <option key={visibility} value={visibility}>{label}</option>
              ))}
            </Select>
          </div>
          {/* Always there: a screen reader only tells about what changes inside it. */}
          <p role="status" className="text-sm text-ink-soft">
            {isFiltered && `Hiện ${shown?.length}/${courses.length} khóa`}
          </p>
          {isFiltered && (
            <Button
              variant="ghost"
              className="h-11 px-3 md:h-9"
              onClick={() => {
                changeFilter(NO_FILTER);
                // This button goes away.
                headingRef.current?.focus();
              }}
            >
              Xóa bộ lọc
            </Button>
          )}
        </div>
      )}

      <QueryStatus
        query={coursesQuery}
        loading="Đang tải khóa học quản lý..."
        fallback="Không tải được danh sách khóa học quản lý."
      />
      {isEmpty && (
        <EmptyCard pose="sleepy">
          <p className="mb-4">Chưa có khóa học nào. Tạo khóa đầu tiên rồi thêm chương và bài học.</p>
          {createButton}
        </EmptyCard>
      )}
      {!isEmpty && shown?.length === 0 && <EmptyCard pose="confused">Không có khóa nào khớp với bộ lọc.</EmptyCard>}
      {shown && shown.length > 0 && (
        <CourseGrid>
          {shown.map((course) => {
            const onChange = () => void (changedId.current = course.id);
            return (
              <ManagedCourseCard
                key={course.id}
                course={course}
                manage={manage}
                showsOwner={isAdmin}
                onChange={onChange}
                onEdit={() => {
                  onChange();
                  setDialog({ kind: 'edit', course });
                  // The list may be old. The form follows it until something is changed there.
                  void coursesQuery.refetch();
                }}
                onShowCode={() => setDialog({ kind: 'code', course })}
              />
            );
          })}
        </CourseGrid>
      )}

      {dialog?.kind === 'new' && (
        <CourseDialog
          manage={manage}
          onClose={close}
          onSaved={(saved) => navigate(`/manage/courses/${saved.id}`, { state: KEEP_FEEDBACK })}
        />
      )}
      {dialog?.kind === 'edit' && <CourseDialog course={openCourse} manage={manage} onClose={close} onSaved={close} />}
      {dialog?.kind === 'code' && openCourse && (
        <Modal open onClose={close} title={`Mời vào khóa ${openCourse.title}`} maxWidth="max-w-lg">
          <InviteCodePanel course={openCourse} />
        </Modal>
      )}
    </div>
  );
}
