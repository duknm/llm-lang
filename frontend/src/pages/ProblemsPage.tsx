import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Circle, Clock, Cpu, Search, Tag } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, DifficultyBadge, Input, Select } from '@/components/ui/primitives';
import type { Difficulty } from '@/types/api';

const POPULAR_TAGS = [
  'Cơ bản',
  'Nhập xuất',
  'Rẽ nhánh',
  'Số học',
  'Mảng',
  'Chuỗi',
  'Sắp xếp',
  'Tham lam',
  'Hai con trỏ',
  'Tìm kiếm nhị phân',
  'Mảng cộng dồn',
  'Mảng hiệu',
  'Mảng 2 chiều',
  'Bảng băm',
  'Cấu trúc dữ liệu',
  'Quy hoạch động',
  'Mô phỏng',
  'HSG Tin học',
];

export function ProblemsPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [course, setCourse] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'solved' | 'unsolved'>('all');
  const [tag, setTag] = useState('');
  const [page, setPage] = useState(1);

  const { data: courses = [] } = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiClient.getCourses(),
  });

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['problems', { search, difficulty, course, statusFilter, tag, page }],
    queryFn: () =>
      apiClient.getProblems({ search, difficulty, course, status: statusFilter, tag, page, pageSize: 12 }),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Kho bài tập lập trình</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Rèn luyện kỹ năng giải quyết vấn đề với hệ thống chấm tự động theo bộ test chuẩn VNOJ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              className="pl-9"
              placeholder="Mã hoặc tên bài (VD: SUM2)..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            className="w-40"
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value as Difficulty | '');
              setPage(1);
            }}
          >
            <option value="">Mọi độ khó</option>
            <option value="Easy">Dễ (Easy)</option>
            <option value="Medium">Trung bình (Medium)</option>
            <option value="Hard">Khó (Hard)</option>
          </Select>
          <Select
            className="w-56"
            value={course}
            onChange={(e) => {
              setCourse(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Mọi khóa học</option>
            {courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </Select>
          <Select
            className="w-40"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'solved' | 'unsolved');
              setPage(1);
            }}
          >
            <option value="all">Mọi trạng thái</option>
            <option value="solved">Đã giải (AC)</option>
            <option value="unsolved">Chưa giải</option>
          </Select>
        </div>
      </div>

      {/* Tag Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 mr-1">
          <Tag className="w-3.5 h-3.5" /> Chủ đề:
        </span>
        <button
          onClick={() => {
            setTag('');
            setPage(1);
          }}
          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
            !tag
              ? 'bg-indigo-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
          }`}
        >
          Tất cả
        </button>
        {POPULAR_TAGS.map((t) => (
          <button
            key={t}
            onClick={() => {
              setTag(tag === t ? '' : t);
              setPage(1);
            }}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              tag === t
                ? 'bg-indigo-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {!user && (
        <Card className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900">
          <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            Đăng nhập để xem chi tiết đề bài, chạy thử và nộp bài chấm tự động.
          </span>
          <Link to="/login" state={{ from: '/problems' }}>
            <Button size="sm">Đăng nhập</Button>
          </Link>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5 w-14 text-center">TT</th>
                <th className="px-4 py-3.5 w-28">Mã bài</th>
                <th className="px-4 py-3.5">Tên bài tập</th>
                <th className="px-4 py-3.5">Chủ đề</th>
                <th className="px-4 py-3.5 w-32">Độ khó</th>
                <th className="px-4 py-3.5 w-44">Giới hạn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    Đang tải danh sách bài tập...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center space-y-2">
                    <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                      {getUserErrorMessage(error, 'Không tải được danh sách bài tập.')}
                    </p>
                    <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
                      Tải lại
                    </Button>
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    Không tìm thấy bài tập phù hợp.
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3.5 text-center">
                      {p.isSolved ? (
                        <span title="Đã giải (AC)">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto" />
                        </span>
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 dark:text-slate-700 mx-auto" />
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      <Link to={`/problems/${p.code}`} className="hover:underline">
                        {p.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                      <Link to={`/problems/${p.code}`} className="hover:text-indigo-600 dark:hover:text-indigo-400">
                        {p.title}
                      </Link>
                      {p.courseSlug && p.courseTitle && (
                        <div className="mt-1">
                          <Link
                            to={`/courses/${p.courseSlug}`}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <BookOpen className="w-3 h-3" />
                            {p.courseTitle}
                          </Link>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {p.tags.map((tg) => (
                          <span
                            key={tg}
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs"
                          >
                            {tg}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <DifficultyBadge difficulty={p.difficulty} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 font-mono">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {p.timeLimitMs}ms
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Cpu className="w-3.5 h-3.5" />
                          {Math.round(p.memoryLimitKb / 1024)}MB
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>
              Trang {page} / {totalPages} (Tổng {data?.total ?? 0} bài tập)
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Sau
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
