// LỊCH SỬ THAY ĐỔI
// 2026-12-28: "Đăng xuất" sang trang đăng nhập trước, để người kế tiếp không bị đưa về trang của người trước
// 2026-12-28: tạo file, tách từ AppLayout để trang làm quiz (không có khung chung) cũng hiện được

import { useNavigate } from 'react-router-dom';
import { StatusText } from '@/components/StatusText';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';

/**
 * Says that the stored session could not be checked, and tries again. Nothing when it could. `returnState`: where the
 * login page leads to after a logout.
 */
export function SessionErrorNotice({ returnState }: { returnState?: unknown }) {
  const navigate = useNavigate();
  const { isLoading, sessionError, logout, refreshMe } = useAuth();
  if (!sessionError) return null;
  return (
    <div className="max-w-xl mx-auto mt-6 px-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-danger-line bg-danger-soft p-4 text-sm">
        <StatusText tone="danger" role="alert" className="min-w-0">
          Chưa kết nối được để mở phiên đăng nhập của bạn. {sessionError}
        </StatusText>
        <Button variant="outline" size="sm" disabled={isLoading} onClick={() => void refreshMe()}>
          {isLoading ? 'Đang thử lại...' : 'Thử lại'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            // Leaves first: a page that needs a login would send the next user back to it.
            navigate('/login', { state: returnState, flushSync: true });
            logout();
          }}
        >
          Đăng xuất
        </Button>
      </div>
    </div>
  );
}
