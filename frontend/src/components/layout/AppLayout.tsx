// LỊCH SỬ THAY ĐỔI
// 2026-12-25: đăng nhập hoặc đăng ký từ trang mã mời thì quay lại đúng trang đó
// 2026-12-24: câu báo chưa kết nối được có icon
// 2026-12-24: tên LLMoon, logo mèo mun, màu theo vai trò; footer bỏ dòng công nghệ
// 2026-12-24: khung báo chưa kết nối được có thêm nút Đăng xuất
// 2026-12-23: khung báo chưa kết nối được kèm nút thử lại; header nằm dưới dòng báo chờ
// 2026-12-23: thêm mục Ôn tập khi đã đăng nhập
// 2026-12-18: đổi logo chữ và footer thành LLM (LLM — Last-minute Language Model)
// 2026-12-18: gỡ menu Bài tập / Lịch sử nộp / Xếp hạng, nút chuyển Mock/Live và nút khôi phục dữ liệu mẫu

/**
 * Khung bố cục chung toàn trang (Navbar + Nội dung chính + Footer):
 * - Tự động ẩn/hiện mục "Quản lý nội dung" (Author/Admin) và "Cấp quyền" (chỉ Admin) theo role.
 * - Hỗ trợ chuyển đổi giao diện Sáng/Tối (Light/Dark mode) và menu di động.
 */
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  FolderKanban,
  Layers,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { StatusText } from '@/components/StatusText';
import { Button, RoleBadge } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export function AppLayout() {
  const { user, isLoading, sessionError, logout, refreshMe } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const canManage = user?.role === 'Author' || user?.role === 'Admin';
  const isAdmin = user?.role === 'Admin';
  // Someone whose session is still being checked is probably logged in.
  const isGuest = !user && !isLoading && !sessionError;

  /** For the login and register links: where to go afterwards. */
  const returnState =
    location.pathname === '/join'
      ? { from: location.pathname + location.hash }
      : ['/login', '/register'].includes(location.pathname)
        ? location.state
        : undefined;

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
      isActive
        ? 'bg-accent-soft text-accent-text'
        : 'text-ink-soft hover:bg-raised hover:text-ink'
    );

  return (
    <div className="min-h-screen flex flex-col bg-page">
      <header className="sticky top-[var(--notice-height)] z-40 h-16 border-b border-line bg-page/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
              <img src="/favicon.svg" alt="" className="w-9 h-9" />
              <span className="text-ink">
                LL<span className="text-accent-text">Moon</span>
              </span>
            </Link>

            <nav className="hidden xl:flex items-center gap-1">
              <NavLink to="/courses" className={navClass}>
                <BookOpen className="w-4 h-4" />
                Khóa học
              </NavLink>
              {user && (
                <NavLink to="/review" className={navClass}>
                  <Layers className="w-4 h-4" />
                  Ôn tập
                </NavLink>
              )}
              {canManage && (
                <NavLink to="/manage" className={navClass}>
                  <FolderKanban className="w-4 h-4" />
                  Quản lý nội dung
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin/users" className={navClass}>
                  <ShieldCheck className="w-4 h-4" />
                  Cấp quyền
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              title={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
              className="p-2 rounded-lg text-ink-soft hover:bg-raised"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2.5 pl-2 border-l border-line">
                <Link
                  to="/profile"
                  className="hidden sm:flex flex-col items-end leading-tight hover:opacity-80 transition-opacity"
                  title="Xem hồ sơ cá nhân"
                >
                  <span className="max-w-28 truncate text-xs font-semibold text-ink xl:max-w-40">
                    {user.displayName}
                  </span>
                  <RoleBadge role={user.role} />
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    logout();
                    navigate('/login', { state: returnState });
                  }}
                  title="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            ) : isGuest && (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  state={returnState}
                  className="inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-lg text-ink-soft hover:bg-raised hover:text-ink transition-colors"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  state={returnState}
                  className="hidden sm:inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-lg bg-accent text-on-accent hover:bg-accent-hover shadow-sm transition-colors"
                >
                  Đăng ký
                </Link>
              </div>
            )}
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenuOpen}
              className="xl:hidden p-2 rounded-lg text-ink-soft hover:bg-raised"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="xl:hidden border-b border-line bg-surface px-4 py-3 space-y-1">
            <NavLink to="/courses" className={navClass} onClick={() => setMobileMenuOpen(false)}>
              <BookOpen className="w-4 h-4" /> Khóa học
            </NavLink>
            {user && (
              <NavLink to="/review" className={navClass} onClick={() => setMobileMenuOpen(false)}>
                <Layers className="w-4 h-4" /> Ôn tập
              </NavLink>
            )}
            {user && (
              <NavLink to="/profile" className={navClass} onClick={() => setMobileMenuOpen(false)}>
                <UserIcon className="w-4 h-4" /> Hồ sơ ({user.displayName})
              </NavLink>
            )}
            {canManage && (
              <NavLink to="/manage" className={navClass} onClick={() => setMobileMenuOpen(false)}>
                <FolderKanban className="w-4 h-4" /> Quản lý nội dung
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin/users" className={navClass} onClick={() => setMobileMenuOpen(false)}>
                <ShieldCheck className="w-4 h-4" /> Cấp quyền
              </NavLink>
            )}
            {isGuest && (
              <NavLink
                to="/register"
                state={returnState}
                className={(state) => cn(navClass(state), 'sm:hidden')}
                onClick={() => setMobileMenuOpen(false)}
              >
                Đăng ký
              </NavLink>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">
        {sessionError && (
          <div className="max-w-xl mx-auto mt-6 px-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-danger-line bg-danger-soft p-4 text-sm">
              <StatusText tone="danger" role="alert" className="min-w-0">
                Chưa kết nối được để mở phiên đăng nhập của bạn. {sessionError}
              </StatusText>
              <Button variant="outline" size="sm" disabled={isLoading} onClick={() => void refreshMe()}>
                {isLoading ? 'Đang thử lại...' : 'Thử lại'}
              </Button>
              <Button variant="ghost" size="sm" onClick={logout}>
                Đăng xuất
              </Button>
            </div>
          </div>
        )}
        <Outlet />
      </main>

      <footer className="border-t border-line bg-surface py-5 text-xs text-ink-muted">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center sm:text-left">LLMoon — Last-minute Language Moon</div>
      </footer>
    </div>
  );
}
