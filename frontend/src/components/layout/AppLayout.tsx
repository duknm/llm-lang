// LỊCH SỬ THAY ĐỔI
// 2027-01-01: chữ ở thanh đáy căn giữa cả khi xuống hai dòng
// 2026-12-31: thêm mục Câu sai
// 2026-12-30: thêm mục Hình ảnh cho Admin
// 2026-12-29: mục Cấp quyền đổi tên thành Tài khoản
// 2026-12-29: trang soạn quiz cũng thu menu còn icon và bỏ thanh đáy như trang bài học
// 2026-12-29: đã đăng nhập thì menu là cột bên trái từ md (SideNav); trang nhiều khung cao vừa màn hình, bỏ footer; đăng xuất hỏi trước khi bỏ bài đang soạn
// 2026-12-28: khung báo chưa kết nối được tách ra SessionErrorNotice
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
 * Khung bố cục chung toàn trang:
 * - Đã đăng nhập, từ md: cột menu bên trái (SideNav). Khách: thanh ngang trên đầu.
 * - Dưới md: thanh đầu trang có nút ☰ đủ mọi mục, và thanh đáy cho các trang chính (trang bài học không có thanh này).
 * - Mục "Quản lý" (Author/Admin), "Tài khoản" và "Hình ảnh" (chỉ Admin) hiện theo role.
 */
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatches } from 'react-router-dom';
import { BookOpen, CircleUser, FolderKanban, House, Images, Layers, LogOut, Menu, Moon, NotebookPen, ShieldCheck, Sun, X } from 'lucide-react';
import { getStoredToken, isEndpointUnavailableError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { BottomBar } from '@/components/BottomBar';
import { SideNav } from '@/components/layout/SideNav';
import type { NavItem } from '@/components/layout/SideNav';
import { SessionErrorNotice } from '@/components/SessionErrorNotice';
import { useHeightVariable } from '@/lib/heightVariable';
import { useLogout } from '@/lib/leaveGuard';
import { useMistakes, useMistakesSummary } from '@/lib/mistakes';
import { cn } from '@/lib/utils';

/** `handle` of a route whose page fills the screen with panes that scroll on their own, see `SplitView`. */
export const SPLIT_PAGE = { isSplit: true };
/** The same, with the menu out of the way: icons only, and no bottom bar on a phone. */
export const EDITOR_PAGE = { ...SPLIT_PAGE, isEditor: true };

export function AppLayout() {
  const { user, isLoading, sessionError } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useHeightVariable('--header-height');
  const handles = useMatches().map((match) => match.handle as Partial<typeof EDITOR_PAGE> | undefined);
  const isSplit = handles.some((handle) => handle?.isSplit);

  // Known at the first render, so the menu does not jump from one side to the other while the session is being checked.
  const hasSideNav = Boolean(user || getStoredToken());
  // Someone whose session is still being checked is probably logged in.
  const isGuest = !user && !isLoading && !sessionError;
  /** A lesson, which has a bottom bar of its own, or an editor. */
  const needsRoom = location.pathname.startsWith('/lessons/') || handles.some((handle) => handle?.isEditor);

  useEffect(() => setMobileMenuOpen(false), [location]);

  // An older API does not have the book. Only known once a page has asked for it: the menu itself never does.
  const bookErrors = [useMistakes(false).error, useMistakesSummary(false).error];
  const hasMistakeBook = Boolean(user) && !bookErrors.some(isEndpointUnavailableError);

  const items: NavItem[] = [
    { to: '/', label: 'Trang chủ', Icon: House },
    { to: '/courses', label: 'Khóa học', Icon: BookOpen },
    ...(user ? [{ to: '/review', label: 'Ôn tập', Icon: Layers }] : []),
    ...(hasMistakeBook ? [{ to: '/mistakes', label: 'Câu sai', Icon: NotebookPen }] : []),
  ];
  const teachItems: NavItem[] = [
    ...(user && user.role !== 'Learner' ? [{ to: '/manage', label: 'Quản lý', Icon: FolderKanban }] : []),
    ...(user?.role === 'Admin'
      ? [
          { to: '/admin/users', label: 'Tài khoản', Icon: ShieldCheck },
          { to: '/admin/images', label: 'Hình ảnh', Icon: Images },
        ]
      : []),
  ];
  const profileItem: NavItem = { to: '/profile', label: 'Hồ sơ', Icon: CircleUser };

  /** For the login and register links: where to go afterwards. */
  const returnState =
    location.pathname === '/join'
      ? { from: location.pathname + location.hash }
      : ['/login', '/register'].includes(location.pathname)
        ? location.state
        : undefined;
  const logout = useLogout(returnState);

  const themeItem = {
    label: theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng',
    shortLabel: theme === 'light' ? 'Giao diện tối' : 'Giao diện sáng',
    Icon: theme === 'light' ? Moon : Sun,
    onClick: toggleTheme,
  };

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
    <div className="flex min-h-[calc(100dvh-var(--notice-height))] bg-page">
      {hasSideNav && (
        <SideNav
          items={items}
          teachItems={teachItems}
          profileItem={profileItem}
          user={user}
          themeItem={themeItem}
          isCompact={needsRoom}
          onLogout={logout}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          ref={headerRef}
          className={cn(
            'sticky top-[var(--notice-height)] z-40 h-16 border-b border-line bg-page/90 backdrop-blur-md',
            hasSideNav && 'md:hidden'
          )}
        >
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 lg:gap-6">
              <Link to="/" className="flex min-h-11 items-center gap-2.5 font-bold text-lg tracking-tight">
                <img src="/favicon.svg" alt="" className="w-9 h-9" />
                <span className="text-ink">
                  LL<span className="text-accent-text">Moon</span>
                </span>
              </Link>

              {!hasSideNav && (
                <nav aria-label="Menu chính" className="hidden items-center md:flex lg:gap-1">
                  {items.map(({ to, label, Icon }) => (
                    <NavLink key={to} to={to} end={to === '/'} className={navClass}>
                      <Icon aria-hidden="true" className="hidden h-4 w-4 lg:block" />
                      {label}
                    </NavLink>
                  ))}
                </nav>
              )}
            </div>

            <div className="flex items-center gap-1 md:gap-2">
              <button onClick={themeItem.onClick} title={themeItem.label} className={iconButton}>
                <themeItem.Icon className="w-4 h-4" />
              </button>

              {user ? (
                <button onClick={logout} title="Đăng xuất" className={iconButton}>
                  <LogOut className="w-4 h-4" />
                </button>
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
              {[...items, ...teachItems, ...(user ? [profileItem] : [])].map(({ to, label, Icon }) => (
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

        <main
          className={cn(
            'flex-1',
            // As high as the screen, and the page itself does not scroll, except on a screen too low for that.
            isSplit &&
              'md:flex md:h-[calc(100dvh-var(--notice-height)-var(--header-height)-var(--bottom-bar-height))] md:min-h-[26rem] md:flex-none md:flex-col'
          )}
        >
          <SessionErrorNotice returnState={returnState} />
          <Outlet />
        </main>

        {!isSplit && (
          <footer className={cn('border-t border-line bg-surface py-5 text-xs text-ink-muted', needsRoom && 'hidden lg:block')}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center sm:text-left">LLMoon — Last-minute Language Moon</div>
          </footer>
        )}

        {user && !needsRoom && (
          <BottomBar className="md:hidden">
            <nav aria-label="Các trang chính" className="flex">
              {[...items, profileItem].map(({ to, label, Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 border-t-2 text-center text-xs font-medium focus-visible:-outline-offset-2',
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
    </div>
  );
}
