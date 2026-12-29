// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, đầu trang và ba tab của một khóa học trong khu Quản lý

import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { apiClient, isAccessLost } from '@/api/client';
import { CourseStatus } from '@/components/manage/CourseStatus';
import { PopupMenu, popupItemClass } from '@/components/PopupMenu';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { readLastCourseId, saveLastCourseId } from '@/lib/courseProgress';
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
  { path: '/settings', label: 'Cài đặt' },
];

export function ManageCourseLayout() {
  const { user } = useAuth();
  const courseId = useParams().courseId!;
  const { pathname } = useLocation();
  const manage = useManage();
  const courseQuery = useQuery({
    queryKey: ['manage-course-detail', courseId],
    queryFn: () => apiClient.getManageCourseDetail(courseId),
  });
  const course = shownData(courseQuery);
  const isLost = isAccessLost(courseQuery.error);

  // For /manage.
  const userId = user!.id;
  const isLoaded = Boolean(course);
  useEffect(() => {
    if (isLoaded) saveLastCourseId(userId, courseId, 'manage');
    else if (isLost && readLastCourseId(userId, 'manage') === courseId) saveLastCourseId(userId, null, 'manage');
  }, [userId, courseId, isLoaded, isLost]);

  const base = `/manage/courses/${courseId}`;
  const title = course?.title ?? (courseQuery.error ? 'Không mở được khóa học' : 'Đang tải khóa học...');
  const openTab = TABS.find(({ path }) => path && pathname.startsWith(base + path)) ?? TABS[0];

  return (
    <div className="md:flex md:min-h-0 md:flex-1 md:flex-col">
      <header className="shrink-0 border-b border-line px-4 pt-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="sr-only">{title}</h1>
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
          {TABS.map(({ path, label }) => (
            <NavLink
              key={path}
              to={base + path}
              end={!path}
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 items-center border-b-[3px] px-3 text-sm font-medium focus-visible:-outline-offset-2 md:min-h-10',
                  isActive ? 'border-accent-text font-semibold text-accent-text' : 'border-transparent text-ink-soft hover:text-ink'
                )
              }
            >
              {label}
            </NavLink>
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
