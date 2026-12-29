// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, bộ lọc của danh sách khóa ở khu Quản lý và cách ghi nó trên địa chỉ trang

import { searchText } from '@/lib/utils';
import type { CourseStatus, CourseSummary, CourseVisibility } from '@/types/api';

/** Empty means any. */
export interface CourseFilter {
  text: string;
  status: CourseStatus | '';
  visibility: CourseVisibility | '';
}

export const NO_FILTER: CourseFilter = { text: '', status: '', visibility: '' };

const oneOf = <T extends string>(value: string | null, known: readonly T[]) => known.find((item) => item === value) ?? '';

/** An address can be typed by hand: what is not known does not filter. */
export const readCourseFilter = (params: URLSearchParams): CourseFilter => ({
  text: params.get('q') ?? '',
  status: oneOf(params.get('status'), ['Published', 'Draft']),
  visibility: oneOf(params.get('visibility'), ['Public', 'Private']),
});

/** For the address, without what is empty. */
export const courseFilterParams = ({ text, status, visibility }: CourseFilter) =>
  Object.fromEntries(Object.entries({ q: text, status, visibility }).filter(([, value]) => value));

export const isFiltering = ({ text, status, visibility }: CourseFilter) => Boolean(text.trim() || status || visibility);

/** @param searchesOwner whether the text may also be the name of the author */
export function filterCourses(courses: CourseSummary[], { text, status, visibility }: CourseFilter, searchesOwner: boolean) {
  const wanted = searchText(text.trim());
  return courses.filter(
    (course) =>
      (!status || course.status === status) &&
      // An older API does not say what a course is: then it only shows without this filter.
      (!visibility || course.visibility === visibility) &&
      searchText(searchesOwner ? `${course.title}\n${course.ownerName}` : course.title).includes(wanted)
  );
}
