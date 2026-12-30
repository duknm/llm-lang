// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tab Bài tập sáng khi mở bài làm từ bài về nhà
// 2026-12-29: thêm tab Bài tập; bài làm mở từ đó thì tab này sáng
// 2026-12-29: thêm link "Các khóa"; bỏ nhớ khóa mở gần nhất
// 2026-12-29: tạo file, đầu trang và ba tab của một khóa học trong khu Quản lý

import { Link, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown, ExternalLink } from 'lucide-react';
import { apiClient } from '@/api/client';
import { CourseStatus } from '@/components/manage/CourseStatus';
import { PopupMenu, popupItemClass } from '@/components/PopupMenu';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { buttonClass } from '@/components/ui/primitives';
import { readHomeworkTakerLink, readTakerLink } from '@/lib/exercises';
import { cn } from '@/lib/utils';
import { useManage, type ManageContext } from '@/pages/manage/ManageArea';
import type { CourseDetail } from '@/types/api';

export interface CourseContext extends ManageContext {
  course: CourseDetail;
  courseQuery: UseQueryResult<CourseDetail>;
}

export const useManagedCourse = () => useOutletContext<CourseContext>();

const TABS = [
  { path: '', label: 'Nội dung' },
  { path: '/learners', label: 'Học viên' },
  { path: '/exercises', label: 'Bài tập' },
  { path: '/settings', label: 'Cài đặt' },
];

export function ManageCourseLayout() {
  const courseId = useParams().courseId!;
  const { pathname, search } = useLocation();
  const manage = useManage();
  const courseQuery = useQuery({
    queryKey: ['manage-course-detail', courseId],
    queryFn: () => apiClient.getManageCourseDetail(courseId),
  });
  const course = shownData(courseQuery);

  const base = `/manage/courses/${courseId}`;
  const title = course?.title ?? (courseQuery.error ? 'Không mở được khóa học' : 'Đang tải khóa học...');
  // An attempt that was opened from the results of a lesson or of homework still belongs to them.
  const params = new URLSearchParams(search);
  const isFromExercises =
    pathname.startsWith(`${base}/learners/`) && Boolean(readTakerLink(params) ?? readHomeworkTakerLink(params));
  const place = isFromExercises ? `${base}/exercises` : pathname;
  const openTab = TABS.find(({ path }) => path && place.startsWith(base + path)) ?? TABS[0];

  return (
    <div className="md:flex md:min-h-0 md:flex-1 md:flex-col">
      <header className="shrink-0 border-b border-line px-4 pt-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="sr-only">{title}</h1>
          <Link
            to="/manage/courses"
            className="-ml-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-1 text-sm text-ink-muted hover:text-ink md:min-h-9"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Các khóa
          </Link>
          <div className="-ml-2 min-w-0 max-w-full">
            <PopupMenu
              align="left"
              triggerClassName="flex min-h-11 max-w-full items-center gap-2 rounded-lg px-2 text-left text-lg font-bold text-ink hover:bg-raised md:min-h-9"
              trigger={
                <>
                  <span className="min-w-0 break-words">{title}</span>
                  <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted" />
                  <span className="sr-only">Đổi khóa học</span>
                </>
              }
            >
              <Link to="/manage/courses" className={popupItemClass('font-semibold text-accent-text')}>
                Tất cả khóa học
              </Link>
              {/* The same tab of the other course. */}
              {manage.courses?.map((other) => (
                <Link
                  key={other.id}
                  to={`/manage/courses/${other.id}${openTab.path}`}
                  aria-current={other.id === courseId || undefined}
                  className={popupItemClass(other.id === courseId ? 'bg-accent-soft text-accent-text' : undefined)}
                >
                  <span className="min-w-0 break-words">{other.title}</span>
                </Link>
              ))}
            </PopupMenu>
          </div>
          {course && (
            <>
              <CourseStatus status={course.status} />
              <PrivateBadge course={course} />
              <Link to={`/courses/${course.slug}`} className={buttonClass('ghost', 'sm', 'min-h-11 md:ml-auto md:min-h-8')}>
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /> Xem như người học
              </Link>
            </>
          )}
        </div>
        <nav aria-label="Các phần của khóa học" className="-mb-px flex gap-1">
          {TABS.map((tab) => (
            <Link
              key={tab.path}
              to={base + tab.path}
              aria-current={tab === openTab ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center border-b-[3px] px-3 text-sm font-medium focus-visible:-outline-offset-2 md:min-h-10',
                tab === openTab
                  ? 'border-accent-text font-semibold text-accent-text'
                  : 'border-transparent text-ink-soft hover:text-ink'
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </header>

      {(courseQuery.error || !course) && (
        <div className="shrink-0 space-y-3 px-4 py-3 sm:px-6">
          <QueryStatus
            query={courseQuery}
            loading="Đang tải nội dung khóa học..."
            fallback="Không thể tải nội dung khóa học."
            notFound="Không tìm thấy khóa học."
          />
          {!course && courseQuery.error && (
            <Link to="/manage/courses" className={buttonClass('outline', 'lg')}>
              Tất cả khóa học
            </Link>
          )}
        </div>
      )}
      {/* The key: nothing that is open or typed stays when the course changes. */}
      {course && <Outlet key={courseId} context={{ ...manage, course, courseQuery } satisfies CourseContext} />}
    </div>
  );
}
