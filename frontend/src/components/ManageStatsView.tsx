/**
 * Giao diện Dashboard Thống kê dành cho Admin và Author trong khu Quản lý (/manage):
 * - Hiển thị các chỉ số tổng quan (Khóa học, Bài tập, Bộ test, Lượt nộp, Tỉ lệ AC, Học viên).
 * - Trực quan hóa phân bố các trạng thái chấm (AC / WA / TLE / MLE / RE / CE) và ngôn ngữ lập trình.
 * - Bảng thống kê số lượt nộp và tỉ lệ giải đúng theo từng bài tập.
 */
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, BookOpen, CheckCircle2, Code2, Cpu, Users } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { Button, Card, DifficultyBadge, ProgressBar } from '@/components/ui/primitives';
import type { ProgrammingLanguage, Verdict } from '@/types/api';

const VERDICT_META: Array<{ key: Verdict; label: string; barClass: string; badgeClass: string }> = [
  {
    key: 'AC',
    label: 'AC · Đúng hoàn toàn',
    barClass: 'bg-emerald-500',
    badgeClass: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    key: 'WA',
    label: 'WA · Sai kết quả',
    barClass: 'bg-rose-500',
    badgeClass: 'text-rose-700 dark:text-rose-300',
  },
  {
    key: 'TLE',
    label: 'TLE · Quá thời gian',
    barClass: 'bg-amber-500',
    badgeClass: 'text-amber-700 dark:text-amber-300',
  },
  {
    key: 'MLE',
    label: 'MLE · Vượt bộ nhớ',
    barClass: 'bg-orange-500',
    badgeClass: 'text-orange-700 dark:text-orange-300',
  },
  {
    key: 'RE',
    label: 'RE · Lỗi thực thi',
    barClass: 'bg-purple-500',
    badgeClass: 'text-purple-700 dark:text-purple-300',
  },
  {
    key: 'CE',
    label: 'CE · Lỗi biên dịch',
    barClass: 'bg-slate-500',
    badgeClass: 'text-slate-700 dark:text-slate-300',
  },
];

const LANG_META: Array<{ key: ProgrammingLanguage; label: string }> = [
  { key: 'c', label: 'C17 (GCC 14)' },
  { key: 'cpp', label: 'C++17 (GCC 14)' },
  { key: 'python', label: 'Python 3.12' },
  { key: 'java', label: 'Java 21 (Temurin)' },
];

export function ManageStatsView() {
  const { data: stats, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['manage-stats'],
    queryFn: () => apiClient.getManageStats(),
  });

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Đang tổng hợp dữ liệu thống kê...
      </div>
    );
  }

  if (error || !stats) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p role="alert" className="text-sm text-slate-700 dark:text-slate-300">
          {getUserErrorMessage(
            error,
            'Không tải được dữ liệu thống kê.',
            'API thống kê quản trị đang chờ Backend triển khai.'
          )}
        </p>
        <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
          Tải lại
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Khóa học &amp; Bài giảng</span>
            <BookOpen className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.publishedCourses + stats.draftCourses}{' '}
            <span className="text-xs font-medium text-slate-500">khóa</span>
          </div>
          <div className="text-xs text-slate-500">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {stats.publishedCourses} xuất bản
            </span>{' '}
            · {stats.draftCourses} bản nháp · {stats.totalLessons} bài học
          </div>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Kho bài tập &amp; Bộ Test</span>
            <Code2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.totalProblems}{' '}
            <span className="text-xs font-medium text-slate-500">bài tập</span>
          </div>
          <div className="text-xs text-slate-500">
            Tổng cộng <b>{stats.totalTestCases}</b> cặp test mẫu &amp; ẩn
          </div>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tổng lượt chấm &amp; Tỉ lệ AC</span>
            <CheckCircle2 className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {stats.acRatePercent}%{' '}
            <span className="text-xs font-medium text-slate-500">đạt AC</span>
          </div>
          <div className="text-xs text-slate-500">
            {stats.verdictBreakdown.AC}/{stats.totalSubmissions} lượt nộp giải đúng
          </div>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{stats.scope === 'all' ? 'Tài khoản hệ thống' : 'Học viên tham gia'}</span>
            <Users className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.scope === 'all' ? stats.totalUsers : stats.totalLearners}
          </div>
          <div className="text-xs text-slate-500">
            {stats.scope === 'all'
              ? `${stats.totalLearners} người học · ${stats.totalAuthors} tác giả`
              : 'Học viên đã đăng ký các khóa học của bạn'}
          </div>
        </Card>
      </div>

      {/* Verdict & Language Distribution */}
      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Phân bố trạng thái chấm (Verdict Distribution)
          </h3>

          <div className="space-y-3">
            {VERDICT_META.map((v) => {
              const count = stats.verdictBreakdown[v.key] || 0;
              const pct =
                stats.totalSubmissions > 0
                  ? Math.round((count / stats.totalSubmissions) * 100)
                  : 0;
              return (
                <div key={v.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${v.badgeClass}`}>{v.label}</span>
                    <span className="font-mono text-slate-500">
                      {count} lượt ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${v.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-5 p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Tỉ trọng ngôn ngữ lập trình
          </h3>

          <div className="space-y-4 pt-1">
            {LANG_META.map((lang) => {
              const count = stats.languageBreakdown[lang.key] || 0;
              const pct =
                stats.totalSubmissions > 0
                  ? Math.round((count / stats.totalSubmissions) * 100)
                  : 0;
              return (
                <div key={lang.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {lang.label}
                    </span>
                    <span className="font-mono text-slate-500">
                      {count} bài nộp ({pct}%)
                    </span>
                  </div>
                  <ProgressBar value={pct} />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Per-Problem Submission & AC Rate Table */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Thống kê chi tiết theo từng bài tập
          </h3>
          <span className="text-xs text-slate-500">Sắp xếp theo số lượt nộp giảm dần</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Mã bài</th>
                <th className="px-4 py-3">Tên bài tập</th>
                <th className="px-4 py-3">Độ khó</th>
                <th className="px-4 py-3 text-center">Lượt nộp</th>
                <th className="px-4 py-3 text-center">Lượt AC</th>
                <th className="px-4 py-3 w-48">Tỉ lệ giải đúng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.problemStats.map((p) => (
                <tr key={p.problemId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    <Link to={`/problems/${p.code}`} className="hover:underline">
                      {p.code}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {p.title}
                  </td>
                  <td className="px-4 py-3">
                    <DifficultyBadge difficulty={p.difficulty} />
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-xs">{p.submissionCount}</td>
                  <td className="px-4 py-3 text-center font-mono text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                    {p.acCount}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ProgressBar value={p.acRatePercent} className="flex-1" />
                      <span className="text-xs font-mono text-slate-600 dark:text-slate-300 w-10 text-right">
                        {p.acRatePercent}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
