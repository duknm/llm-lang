// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, menu dọc bên trái cho người đã đăng nhập

import { Link, NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { User } from '@/types/api';

export interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
}

/**
 * The menu from `md` on for someone who is logged in. Icons only on a tablet, and at any width with `isCompact`: the
 * names are still there for screen readers and as tooltips.
 */
export function SideNav({
  items,
  teachItems,
  profileItem,
  user,
  themeItem,
  isCompact,
  onLogout,
}: {
  items: NavItem[];
  teachItems: NavItem[];
  profileItem: NavItem;
  /** Null while the session is being checked. */
  user: User | null;
  themeItem: { label: string; shortLabel: string; Icon: LucideIcon; onClick: () => void };
  isCompact: boolean;
  onLogout: () => void;
}) {
  const text = isCompact ? 'sr-only' : 'sr-only lg:not-sr-only lg:min-w-0 lg:truncate';
  const itemClass = cn(
    'flex min-h-11 w-full items-center justify-center gap-3 rounded-lg px-3 text-sm font-medium text-ink-soft transition-colors hover:bg-raised hover:text-ink focus-visible:-outline-offset-2',
    !isCompact && 'lg:min-h-10 lg:justify-start'
  );
  const link = ({ to, label, Icon }: NavItem, name?: string) => (
    <li key={to}>
      <NavLink
        to={to}
        end={to === '/'}
        title={name ? `${label}: ${name}` : label}
        className={({ isActive }) =>
          cn(itemClass, isActive && 'bg-accent-soft font-semibold text-accent-text hover:bg-accent-soft hover:text-accent-text')
        }
      >
        <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
        <span className={text}>
          {label}
          {name && <span className="block truncate text-xs font-normal text-ink-muted"> {name}</span>}
        </span>
      </NavLink>
    </li>
  );

  return (
    <div
      className={cn(
        'sticky top-[var(--notice-height)] z-40 hidden h-[calc(100dvh-var(--notice-height))] w-16 shrink-0 flex-col gap-4 overflow-y-auto border-r border-line bg-page p-2 md:flex',
        !isCompact && 'lg:w-56 lg:p-3'
      )}
    >
      <Link
        to="/"
        title="LLMoon"
        className={cn(
          'flex min-h-11 items-center justify-center gap-2.5 rounded-lg text-lg font-bold tracking-tight text-ink focus-visible:-outline-offset-2',
          !isCompact && 'lg:justify-start lg:px-2'
        )}
      >
        <img src="/favicon.svg" alt="" className="h-9 w-9 shrink-0" />
        <span className={text}>
          LL<span className="text-accent-text">Moon</span>
        </span>
      </Link>

      <nav aria-label="Menu chính" className="space-y-1">
        <ul className="space-y-1">{items.map((item) => link(item))}</ul>
        {teachItems.length > 0 && (
          <>
            <p id="teach-heading" className={cn('sr-only text-xs text-ink-muted', !isCompact && 'lg:not-sr-only lg:px-3 lg:pt-4')}>
              Dạy học
            </p>
            <ul aria-labelledby="teach-heading" className={cn('space-y-1 border-t border-line pt-2', !isCompact && 'lg:border-0 lg:pt-0')}>
              {teachItems.map((item) => link(item))}
            </ul>
          </>
        )}
      </nav>

      <ul aria-label="Tài khoản" className="mt-auto space-y-1 border-t border-line pt-2">
        {user && link(profileItem, user.displayName)}
        <li>
          <button type="button" title={themeItem.label} onClick={themeItem.onClick} className={itemClass}>
            <themeItem.Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span className={text}>{themeItem.shortLabel}</span>
          </button>
        </li>
        {user && (
          <li>
            <button type="button" title="Đăng xuất" onClick={onLogout} className={itemClass}>
              <LogOut aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span className={text}>Đăng xuất</span>
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
