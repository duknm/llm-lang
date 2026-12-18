import { useQuery } from '@tanstack/react-query';
import { Award, Medal, Trophy } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, RoleBadge } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export function LeaderboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['leaderboard', 1],
    queryFn: () => apiClient.getLeaderboard(1, 50),
  });

  const items = data?.items ?? [];
  const top3 = items.slice(0, 3);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <Trophy className="w-6 h-6 text-amber-500" />
          Bảng xếp hạng Coder
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Xếp hạng theo tổng số bài giải đúng (AC). Khi bằng điểm, ưu tiên người đạt AC cuối cùng sớm hơn.
        </p>
      </div>

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="grid sm:grid-cols-3 gap-4">
          {top3.map((entry, idx) => {
            const colors = [
              'from-amber-500/15 to-yellow-500/5 border-amber-300 dark:border-amber-700',
              'from-slate-400/15 to-slate-300/5 border-slate-300 dark:border-slate-700',
              'from-orange-500/15 to-amber-600/5 border-orange-300 dark:border-orange-800',
            ];
            return (
              <Card key={entry.userId} className={`p-5 bg-gradient-to-br ${colors[idx]}`}>
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {idx === 0 ? <Trophy className="w-4 h-4" /> : idx === 1 ? <Medal className="w-4 h-4" /> : <Award className="w-4 h-4" />}
                    Hạng #{entry.rank}
                  </span>
                  <RoleBadge role={entry.role} />
                </div>
                <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {entry.displayName}
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {entry.solvedCount} <span className="text-xs font-semibold">bài AC</span>
                  </span>
                  <span className="text-xs text-slate-500">{entry.totalSubmissions} lượt nộp</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5 w-20 text-center">Hạng</th>
                <th className="px-4 py-3.5">Thành viên</th>
                <th className="px-4 py-3.5">Vai trò</th>
                <th className="px-4 py-3.5 text-center">Số bài AC</th>
                <th className="px-4 py-3.5 text-center">Tổng lượt nộp</th>
                <th className="px-4 py-3.5">Thời điểm AC cuối</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    Đang tải bảng xếp hạng...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center space-y-2">
                    <p role="alert" className="text-sm text-slate-700 dark:text-slate-300">
                      {getUserErrorMessage(
                        error,
                        'Không tải được bảng xếp hạng.',
                        'Bảng xếp hạng đang được cập nhật ở phía Backend.'
                      )}
                    </p>
                    <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
                      Tải lại
                    </Button>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    Chưa có dữ liệu xếp hạng.
                  </td>
                </tr>
              ) : (
                items.map((entry) => {
                  const isMe = user?.id === entry.userId;
                  return (
                    <tr
                      key={entry.userId}
                      className={
                        isMe
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 font-medium'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="px-4 py-3.5 text-center font-bold text-slate-700 dark:text-slate-200">
                        #{entry.rank}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                        {entry.displayName}{' '}
                        {isMe && (
                          <span className="ml-1.5 text-[11px] px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                            Bạn
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <RoleBadge role={entry.role} />
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs">
                          {entry.solvedCount}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs text-slate-600 dark:text-slate-300">
                        {entry.totalSubmissions}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {formatDateTime(entry.lastAcAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
