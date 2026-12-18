/**
 * Trang lịch sử nộp bài (F8):
 * - Hỗ trợ lọc "Tất cả" hoặc "Bài của tôi" và lọc theo mã bài tập, có phân trang.
 * - Bảo mật mã nguồn: Chỉ hiển thị nút "Xem code" đối với bài của chính mình, Tác giả bài tập đó hoặc Admin.
 */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Code2, Eye, Lock, Search } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { CodeEditor } from '@/components/CodeEditor';
import {
  Button,
  Card,
  Input,
  Modal,
  VerdictBadge,
} from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export function SubmissionsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const problemFilter = searchParams.get('problem') ?? '';
  const onlyMine = searchParams.get('onlyMine') === 'true';
  const requestedPage = Number(searchParams.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, 2147483647)
    : 1;
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const setFilter = (key: 'problem' | 'onlyMine' | 'page', value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  };

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['submissions', { onlyMine, userId: user?.id, problemFilter, page }],
    queryFn: () =>
      apiClient.getSubmissions({
        onlyMine,
        problem: problemFilter,
        page,
        pageSize: 12,
      }),
    refetchInterval: (query) => (query.state.error ? false : 3000),
  });

  const {
    data: detail,
    isLoading: detailLoading,
    error: detailError,
    isFetching: isFetchingDetail,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['submission', selectedId, user?.id],
    queryFn: () => apiClient.getSubmissionById(selectedId!),
    enabled: Boolean(selectedId),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Lịch sử nộp bài</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Theo dõi kết quả chấm theo thời gian thực · Mã nguồn chỉ hiển thị với chủ bài nộp, Tác giả đề hoặc Admin
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              aria-pressed={!onlyMine}
              onClick={() => setFilter('onlyMine', '')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                !onlyMine
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              aria-pressed={onlyMine}
              onClick={() => setFilter('onlyMine', 'true')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                onlyMine
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Bài của tôi
            </button>
          </div>

          <div className="relative w-48">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              className="pl-9"
              placeholder="Lọc mã bài (SUM2)..."
              value={problemFilter}
              onChange={(e) => setFilter('problem', e.target.value)}
            />
          </div>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5">Thời gian</th>
                <th className="px-4 py-3.5">Người nộp</th>
                <th className="px-4 py-3.5">Bài tập</th>
                <th className="px-4 py-3.5">Ngôn ngữ</th>
                <th className="px-4 py-3.5">Kết quả (Verdict)</th>
                <th className="px-4 py-3.5">Test</th>
                <th className="px-4 py-3.5">Thời gian / RAM</th>
                <th className="px-4 py-3.5 text-right">Mã nguồn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    Đang tải lịch sử nộp bài...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <p role="alert" className="mb-2 text-sm text-rose-700 dark:text-rose-300">
                      {getUserErrorMessage(error, 'Không tải được lịch sử nộp bài.')}
                    </p>
                    <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
                      Tải lại
                    </Button>
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    Chưa có bài nộp nào khớp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                data.items.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(sub.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {sub.userDisplayName}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/problems/${sub.problemCode}`}
                        className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {sub.problemCode}
                      </Link>
                      <div className="text-xs text-slate-500 line-clamp-1">{sub.problemTitle}</div>
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-xs text-slate-600 dark:text-slate-300">
                      {sub.language}
                    </td>
                    <td className="px-4 py-3">
                      <VerdictBadge status={sub.status} verdict={sub.verdict} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {sub.status === 'Done' ? `${sub.passedCount}/${sub.totalCount}` : '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {sub.status === 'Done' ? `${sub.maxTimeMs} ms · ${sub.maxMemoryKb} KB` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {sub.canViewDetail ? (
                        <Button variant="outline" size="sm" onClick={() => setSelectedId(sub.id)}>
                          <Eye className="w-3.5 h-3.5" />
                          Xem code
                        </Button>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-xs text-slate-400"
                          title="Không được xem code của người học khác"
                        >
                          <Lock className="w-3.5 h-3.5" /> Đã khóa
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {(totalPages > 1 || page > 1) && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>
              Trang {page} / {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setFilter('page', String(Math.min(page - 1, totalPages)))}
              >
                Trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setFilter('page', String(page + 1))}
              >
                Sau
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Source Code & Verdict Modal */}
      <Modal
        open={Boolean(selectedId)}
        onClose={() => setSelectedId(null)}
        title={`Chi tiết bài nộp ${detail ? `#${detail.problemCode} — ${detail.userDisplayName}` : ''}`}
        maxWidth="max-w-4xl"
      >
        {detailError ? (
          <div className="py-8 text-center">
            <p role="alert" className="mb-2 text-sm text-rose-700 dark:text-rose-300">
              Không tải được chi tiết bài nộp. {detailError.message}
            </p>
            <Button variant="outline" size="sm" disabled={isFetchingDetail} onClick={() => void refetchDetail()}>
              Tải lại
            </Button>
          </div>
        ) : detailLoading || !detail ? (
          <div className="py-12 text-center text-sm text-slate-500">Đang tải chi tiết bài nộp...</div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <VerdictBadge status={detail.status} verdict={detail.verdict} />
                <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  {detail.passedCount}/{detail.totalCount} test · {detail.maxTimeMs} ms · {detail.maxMemoryKb} KB
                </span>
              </div>
              <span className="text-xs text-slate-500">{formatDateTime(detail.createdAt)}</span>
            </div>

            {detail.compileOutput && (
              <pre className="p-3 rounded-xl bg-rose-950 text-rose-200 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                {detail.compileOutput}
              </pre>
            )}

            {detail.testResults.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {detail.testResults.map((tr) => (
                  <span
                    key={tr.id}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border ${
                      tr.verdict === 'AC'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300'
                    }`}
                  >
                    Test #{tr.orderIndex}: {tr.verdict} ({tr.timeMs}ms)
                  </span>
                ))}
              </div>
            )}

            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                <Code2 className="w-3.5 h-3.5" />
                Mã nguồn đã nộp ({detail.language.toUpperCase()})
              </div>
              <div className="h-72 rounded-xl overflow-hidden border border-slate-800">
                <CodeEditor
                  language={detail.language === 'cpp' ? 'cpp' : detail.language}
                  value={detail.sourceCode}
                  readOnly
                  fontSize={13}
                />
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
