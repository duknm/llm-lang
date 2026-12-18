import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, CheckCircle2, Code2, Cpu, Shield, Trophy } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { Button, Card, ProgressBar } from '@/components/ui/primitives';

export function HomePage() {
  const {
    data: courses = [],
    isLoading: coursesLoading,
    error: coursesError,
    isFetching: coursesFetching,
    refetch: refetchCourses,
  } = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiClient.getCourses(),
  });

  const { data: leaderboard, error: leaderboardError } = useQuery({
    queryKey: ['leaderboard', 1],
    queryFn: () => apiClient.getLeaderboard(1, 5),
  });

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-gradient-to-b from-indigo-50/70 via-white to-slate-50 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100/80 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 text-xs font-semibold">
              <Cpu className="w-3.5 h-3.5" />
              Lộ trình khóa học bài bản · Chấm code tự động C / C++ / Python / Java
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              Học lập trình từ gốc,{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-emerald-500">
                chấm test tức thì
              </span>{' '}
              ngay trên trình duyệt.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Kết hợp lộ trình bài giảng có cấu trúc kiểu Codelearn với hệ thống chấm bài tự động theo bộ test chuẩn
              VNOJ (AC, WA, TLE, MLE, RE, CE) trên Monaco Editor.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/courses">
                <Button size="lg">
                  Khám phá khóa học
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/problems">
                <Button variant="outline" size="lg">
                  <Code2 className="w-4 h-4" />
                  Luyện tập kho bài tập
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg">
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
                <div className="text-xl font-bold text-slate-900 dark:text-white">4 ngôn ngữ</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">C17 · C++ · Python 3.12 · Java 21</div>
              </div>
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
                <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">&lt; 3 giây</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Phản hồi kết quả từng test</div>
              </div>
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
                <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400">256 MB</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Container cô lập an toàn</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500" />
                  <span className="w-3 h-3 rounded-full bg-amber-500" />
                  <span className="w-3 h-3 rounded-full bg-emerald-500" />
                </div>
                <span className="text-xs font-mono text-slate-400">SUM2.cpp · Monaco Judge</span>
              </div>
              <pre className="p-4 text-xs sm:text-[13px] font-mono leading-relaxed overflow-x-auto text-slate-200">
{`#include <bits/stdc++.h>
using namespace std;

int main() {
    long long a, b;
    cin >> a >> b;
    cout << a + b << "\\n";
    return 0;
}`}
              </pre>
              <div className="px-4 py-3 bg-emerald-950/50 border-t border-emerald-800/50 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Verdict: AC (5/5 test cases passed)
                </span>
                <span className="font-mono text-slate-400">12 ms · 3,420 KB</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Courses & Top Leaderboard */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              Lộ trình khóa học nổi bật
            </h2>
            <Link to="/courses" className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Xem tất cả →
            </Link>
          </div>

          {coursesLoading ? (
            <Card className="p-8 text-center text-sm text-slate-500">Đang tải danh sách khóa học...</Card>
          ) : coursesError ? (
            <Card className="p-8 text-center space-y-3">
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {getUserErrorMessage(coursesError, 'Không kết nối được tới máy chủ khóa học.')}
              </p>
              <Button variant="outline" size="sm" disabled={coursesFetching} onClick={() => void refetchCourses()}>
                Tải lại
              </Button>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {courses.map((course) => (
              <Card key={course.id} className="p-5 flex flex-col justify-between hover:border-indigo-400 transition-colors">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {course.level === 'Beginner' ? 'Cơ bản' : course.level === 'Intermediate' ? 'Trung cấp' : 'Nâng cao'}
                    </span>
                    <span className="text-xs text-slate-500">
                      {course.chapterCount} chương · {course.lessonCount} bài
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-2">
                    {course.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                    {course.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Tiến độ hoàn thành</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{course.progressPercent}%</span>
                    </div>
                    <ProgressBar value={course.progressPercent} />
                  </div>
                  <Link to={`/courses/${course.slug}`} className="block">
                    <Button variant="secondary" className="w-full">
                      Vào học ngay
                    </Button>
                  </Link>
                </div>
              </Card>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              Bảng vàng AC
            </h2>
            <Link to="/leaderboard" className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Chi tiết →
            </Link>
          </div>

          <Card className="divide-y divide-slate-100 dark:divide-slate-800">
            {leaderboardError || !leaderboard?.items?.length ? (
              <div className="p-5 text-xs text-slate-500 text-center">
                {leaderboardError
                  ? 'Bảng xếp hạng sẽ hiển thị sau khi Backend kích hoạt tính năng chấm bài.'
                  : 'Chưa có dữ liệu bảng xếp hạng.'}
              </div>
            ) : (
              leaderboard.items.map((entry) => (
                <div key={entry.userId} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-700 dark:text-slate-200">
                      #{entry.rank}
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{entry.displayName}</div>
                      <div className="text-xs text-slate-500">{entry.totalSubmissions} lượt nộp</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                    {entry.solvedCount} bài AC
                  </span>
                </div>
              ))
            )}
          </Card>

          <Card className="p-4 bg-slate-900 text-slate-100 border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 mb-1">
              <Shield className="w-4 h-4" />
              Kiến trúc chấm an toàn
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Mỗi lượt nộp được thực thi trong container Docker dùng một lần (vô hiệu hóa mạng, giới hạn 256 MB RAM &amp;
              64 tiến trình), xóa sạch ngay sau khi chấm.
            </p>
          </Card>
        </div>
      </section>
    </div>
  );
}
