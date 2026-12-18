import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Flame, Send, User as UserIcon } from 'lucide-react';
import { apiClient, getUserErrorMessage, isEndpointUnavailableError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import {
  Button,
  Card,
  DifficultyBadge,
  ProgressBar,
  RoleBadge,
} from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import type { ProgrammingLanguage } from '@/types/api';

const LANG_LABELS: Record<ProgrammingLanguage, string> = {
  c: 'C17',
  cpp: 'C++17',
  python: 'Python 3.12',
  java: 'Java 21',
};

export function ProfilePage() {
  const { user: authUser } = useAuth();
  const {
    data: profile,
    isLoading,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => apiClient.getMyProfile(),
  });

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-slate-500">Đang tải hồ sơ người dùng...</div>;
  }

  if (error || !profile) {
    const isNotReady = isEndpointUnavailableError(error);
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
              error,
              'Không tải được hồ sơ người dùng.',
              'Thống kê hồ sơ chi tiết đang chờ Backend hoàn thiện.'
            )}
          </p>
          <div className="flex items-center justify-center gap-2">
            <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
              Tải lại
            </Button>
            <Link to="/courses">
              <Button size="sm">Về khóa học</Button>
            </Link>
            <Link to="/problems">
              <Button variant="secondary" size="sm">Kho bài tập</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const acRate =
    profile.totalSubmissions > 0
      ? Math.round((profile.acSubmissionsCount / profile.totalSubmissions) * 100)
      : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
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

        <div className="grid grid-cols-3 gap-3 sm:w-96">
          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 text-center">
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {profile.solvedCount}
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Bài đã AC</div>
          </div>
          <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900 text-center">
            <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
              {profile.totalSubmissions}
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Lượt nộp</div>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 text-center">
            <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">{acRate}%</div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Tỉ lệ AC</div>
          </div>
        </div>
      </Card>

      <div className="grid md:grid-cols-12 gap-6">
        {/* Language Breakdown */}
        <Card className="md:col-span-5 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-500" />
              Ngôn ngữ lập trình yêu thích
            </h2>
            {profile.favoriteLanguage && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {LANG_LABELS[profile.favoriteLanguage]}
              </span>
            )}
          </div>

          <div className="space-y-3 pt-1">
            {(Object.keys(LANG_LABELS) as ProgrammingLanguage[]).map((lang) => {
              const cnt = profile.languageCounts[lang] || 0;
              const pct =
                profile.totalSubmissions > 0 ? Math.round((cnt / profile.totalSubmissions) * 100) : 0;
              return (
                <div key={lang} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {LANG_LABELS[lang]}
                    </span>
                    <span className="font-mono text-slate-500">
                      {cnt} bài nộp ({pct}%)
                    </span>
                  </div>
                  <ProgressBar value={pct} />
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <Link
              to="/submissions"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <Send className="w-3.5 h-3.5" />
              Xem toàn bộ lịch sử nộp bài →
            </Link>
          </div>
        </Card>

        {/* Solved Problems List */}
        <Card className="md:col-span-7 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            Danh sách bài tập đã giải ({profile.solvedProblems.length})
          </h2>

          {profile.solvedProblems.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Bạn chưa giải bài tập nào.{' '}
              <Link to="/problems" className="text-indigo-600 font-semibold hover:underline">
                Thử sức ngay!
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {profile.solvedProblems.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <Link
                      to={`/problems/${p.code}`}
                      className="text-sm font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                      <span className="font-mono text-indigo-600 dark:text-indigo-400 mr-2">
                        #{p.code}
                      </span>
                      {p.title}
                    </Link>
                    <div className="text-xs text-slate-400">AC lần đầu: {formatDateTime(p.solvedAt)}</div>
                  </div>
                  <DifficultyBadge difficulty={p.difficulty} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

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
