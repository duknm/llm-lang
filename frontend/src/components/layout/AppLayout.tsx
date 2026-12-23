// LỊCH SỬ THAY ĐỔI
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
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Code2,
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
import { Button, RoleBadge } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export function AppLayout() {
  const { user, isLoading, sessionError, logout, refreshMe } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const canManage = user?.role === 'Author' || user?.role === 'Admin';
  const isAdmin = user?.role === 'Admin';
  // Someone whose session is still being checked is probably logged in.
  const isGuest = !user && !isLoading && !sessionError;

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
      isActive
        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
    );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-[var(--notice-height)] z-40 h-16 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-500 flex items-center justify-center text-white shadow-sm">
                <Code2 className="w-5 h-5" />
              </div>
              <span className="text-slate-900 dark:text-white">
                <span className="text-indigo-600 dark:text-indigo-400">LLM</span>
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
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-800">
                <Link
                  to="/profile"
                  className="hidden sm:flex flex-col items-end leading-tight hover:opacity-80 transition-opacity"
                  title="Xem hồ sơ cá nhân"
                >
                  <span className="max-w-28 truncate text-xs font-semibold text-slate-900 dark:text-slate-100 xl:max-w-40">
                    {user.displayName}
                  </span>
                  <RoleBadge role={user.role} />
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    logout();
                    navigate('/login');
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
                  className="inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="hidden sm:inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition-colors"
                >
                  Đăng ký
                </Link>
              </div>
            )}
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenuOpen}
              className="xl:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="xl:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1">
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
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-4 text-sm">
              <p role="alert" className="min-w-0 break-words text-rose-700 dark:text-rose-300">
                Chưa kết nối được để mở phiên đăng nhập của bạn. {sessionError}
              </p>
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

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-5 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>LLM — Last-minute Language Model</span>
          <span>ASP.NET Core 10 · React + TypeScript</span>
        </div>
      </footer>
    </div>
  );
}
