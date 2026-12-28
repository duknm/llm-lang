// LỊCH SỬ THAY ĐỔI
// 2026-12-28: menu hiện thẳng trên header từ md; dưới md có thanh dưới màn hình (trong bài học thì không); thêm mục Trang chủ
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
 * - Hỗ trợ chuyển đổi giao diện Sáng/Tối (Light/Dark mode).
 * - Dưới md: thanh dưới màn hình cho các trang chính, nút ☰ có đủ mọi mục (trang bài học không có thanh này).
 */
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CircleUser,
  FolderKanban,
  House,
  Layers,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { BottomBar } from '@/components/BottomBar';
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
  // A lesson has a bottom bar of its own.
  const isLesson = location.pathname.startsWith('/lessons/');

  useEffect(() => setMobileMenuOpen(false), [location]);

  const navItems = [
    { to: '/', label: 'Trang chủ', Icon: House, isShown: true, isInBottomBar: true },
    { to: '/courses', label: 'Khóa học', Icon: BookOpen, isShown: true, isInBottomBar: true },
    { to: '/review', label: 'Ôn tập', Icon: Layers, isShown: Boolean(user), isInBottomBar: true },
    { to: '/manage', label: 'Quản lý nội dung', Icon: FolderKanban, isShown: canManage },
    { to: '/admin/users', label: 'Cấp quyền', Icon: ShieldCheck, isShown: isAdmin },
  ].filter((item) => item.isShown);
  // In the header itself the name of the user leads there.
  const profileItem = { to: '/profile', label: 'Hồ sơ', Icon: CircleUser };

  /** For the login and register links: where to go afterwards. */
  const returnState =
    location.pathname === '/join'
      ? { from: location.pathname + location.hash }
      : ['/login', '/register'].includes(location.pathname)
        ? location.state
        : undefined;

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors md:min-h-9',
      isActive
        ? 'bg-accent-soft text-accent-text'
        : 'text-ink-soft hover:bg-raised hover:text-ink'
    );

  const iconButton =
    'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-raised md:h-9 md:w-9';

  return (
    <div className="min-h-dvh flex flex-col bg-page">
      <header className="sticky top-[var(--notice-height)] z-40 h-16 border-b border-line bg-page/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 lg:gap-6">
            <Link to="/" className="flex min-h-11 items-center gap-2.5 font-bold text-lg tracking-tight">
              <img src="/favicon.svg" alt="" className="w-9 h-9" />
              <span className="text-ink">
                LL<span className="text-accent-text">Moon</span>
              </span>
            </Link>

            {/* Without icons on a tablet, or the five items of an Admin would not fit. */}
            <nav aria-label="Menu chính" className="hidden items-center md:flex lg:gap-1">
              {navItems.map(({ to, label, Icon }) => (
                <NavLink key={to} to={to} end={to === '/'} className={navClass}>
                  <Icon aria-hidden="true" className="hidden h-4 w-4 lg:block" />
                  {to === '/manage' ? (
                    <span>
                      Quản lý<span className="hidden xl:inline"> nội dung</span>
                    </span>
                  ) : (
                    label
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1 md:gap-2">
            <button
              onClick={toggleTheme}
              title={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
              className={iconButton}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-1 md:border-l md:border-line md:pl-2 lg:gap-2.5">
                <Link
                  to="/profile"
                  className="hidden md:flex md:h-9 md:min-w-9 md:items-center md:justify-center hover:opacity-80 transition-opacity"
                  title="Xem hồ sơ cá nhân"
                >
                  <CircleUser aria-hidden="true" className="h-5 w-5 text-ink-soft lg:hidden" />
                  <span className="hidden flex-col items-end leading-tight lg:flex">
                    <span className="max-w-28 truncate text-xs font-semibold text-ink xl:max-w-40">
                      {user.displayName}
                    </span>
                    <RoleBadge role={user.role} />
                  </span>
                </Link>
                <button
                  onClick={() => {
                    // Leaves first: a page that needs a login would send the next user back to it.
                    navigate('/login', { state: returnState, flushSync: true });
                    logout();
                  }}
                  title="Đăng xuất"
                  className={iconButton}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : isGuest && (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  state={returnState}
                  className="inline-flex items-center justify-center h-11 whitespace-nowrap px-3 text-xs font-medium rounded-lg md:h-8 text-ink-soft hover:bg-raised hover:text-ink transition-colors"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  state={returnState}
                  className="hidden sm:inline-flex items-center justify-center h-11 whitespace-nowrap md:h-8 px-3 text-xs font-medium rounded-lg bg-accent text-on-accent hover:bg-accent-hover shadow-sm transition-colors"
                >
                  Đăng ký
                </Link>
              </div>
            )}
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenuOpen}
              className={cn(iconButton, 'md:hidden')}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Tất cả các mục"
            className="flex flex-col items-stretch border-b border-line bg-surface px-4 py-3 md:hidden"
          >
            {[...navItems, ...(user ? [profileItem] : [])].map(({ to, label, Icon }) => (
              <NavLink key={to} to={to} end={to === '/'} className={navClass}>
                <Icon aria-hidden="true" className="w-4 h-4" /> {label}
              </NavLink>
            ))}
            {isGuest && (
              <NavLink to="/register" state={returnState} className={(state) => cn(navClass(state), 'sm:hidden')}>
                Đăng ký
              </NavLink>
            )}
          </nav>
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

      <footer className={cn('border-t border-line bg-surface py-5 text-xs text-ink-muted', isLesson && 'hidden lg:block')}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center sm:text-left">LLMoon — Last-minute Language Moon</div>
      </footer>

      {user && !isLesson && (
        <BottomBar className="md:hidden">
          <nav aria-label="Các trang chính" className="flex">
            {[...navItems.filter((item) => item.isInBottomBar), profileItem].map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 border-t-2 text-xs font-medium focus-visible:-outline-offset-2',
                    // Not by color alone: the item of this page also has a line on top.
                    isActive ? 'border-accent-text text-accent-text' : 'border-transparent text-ink-soft'
                  )
                }
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
                {label}
              </NavLink>
            ))}
          </nav>
        </BottomBar>
      )}
    </div>
  );
}
