// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem
// 2026-12-18: gỡ thống kê AC, ngôn ngữ lập trình và danh sách bài đã giải; giữ thông tin tài khoản và khóa đang học

import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, User as UserIcon } from 'lucide-react';
import { apiClient, getUserErrorMessage, isEndpointUnavailableError } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, ProgressBar, RoleBadge } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export function ProfilePage() {
  const { user: authUser } = useAuth();
  const query = useQuery({ queryKey: ['my-profile'], queryFn: () => apiClient.getMyProfile() });
  const profile = shownData(query);

  if (query.isPending) {
    return <div className="py-16 text-center text-sm text-slate-500">Đang tải hồ sơ người dùng...</div>;
  }

  if (!profile) {
    const isNotReady = isEndpointUnavailableError(query.error);
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        {isNotReady && authUser && (
          <Card className="p-6 flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-white flex items-center justify-center shrink-0">
              <UserIcon className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">{authUser.displayName}</h1>
                <RoleBadge role={authUser.role} />
              </div>
              <p className="text-sm text-slate-500 font-mono">{authUser.email}</p>
            </div>
          </Card>
        )}

        <Card className="p-6 text-center space-y-3">
          <p role="alert" className="text-sm text-slate-700 dark:text-slate-300">
            {getUserErrorMessage(
              query.error,
              'Không tải được hồ sơ người dùng.',
              'Thống kê hồ sơ chi tiết đang chờ Backend hoàn thiện.'
            )}
          </p>
          <div className="flex items-center justify-center gap-2">
            <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
              Tải lại
            </Button>
            <Link to="/courses">
              <Button size="sm">Về khóa học</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <QueryStatus query={query} loading="" fallback="Không tải được hồ sơ người dùng." />

      {/* Header Profile Card */}
      <Card className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-white flex items-center justify-center shadow-md shrink-0">
            <UserIcon className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                {profile.user.displayName}
              </h1>
              <RoleBadge role={profile.user.role} />
            </div>
            <p className="text-sm text-slate-500 font-mono mt-0.5">{profile.user.email}</p>
            <p className="text-xs text-slate-400 mt-1">
              Tham gia từ: {formatDateTime(profile.user.createdAt)}
            </p>
          </div>
        </div>
      </Card>

      {/* Enrolled Courses */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Khóa học đang tham gia ({profile.enrolledCourses.length})
        </h2>

        {profile.enrolledCourses.length === 0 ? (
          <Card className="p-8 text-center text-sm text-slate-500">
            Bạn chưa đăng ký khóa học nào.{' '}
            <Link to="/courses" className="text-indigo-600 font-semibold hover:underline">
              Khám phá các khóa học
            </Link>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {profile.enrolledCourses.map((c) => (
              <Card key={c.id} className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/courses/${c.slug}`}
                    className="font-bold text-slate-900 dark:text-white hover:text-indigo-600"
                  >
                    {c.title}
                  </Link>
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {c.progressPercent}%
                  </span>
                </div>
                <ProgressBar value={c.progressPercent} />
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span>
                    Đã hoàn thành {c.completedLessons}/{c.lessonCount} bài học
                  </span>
                  <Link
                    to={`/courses/${c.slug}`}
                    className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Học tiếp →
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
