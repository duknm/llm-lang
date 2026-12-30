// LỊCH SỬ THAY ĐỔI
// 2026-12-30: Modal đang lưu thì bấm ra ngoài cũng không đóng
// 2026-12-30: Modal mở chồng nhau: chỉ cửa sổ trên cùng nhận phím, cửa sổ mở sau nằm trên; closesOutside
// 2026-12-29: Modal nhiều khung có kiểu cao vừa nội dung (fitsContent), mép trên đứng yên
// 2026-12-29: Modal có nút ở đầu cửa sổ (actions), kiểu nhiều khung tự cuộn (hasPanes) và nơi trả focus khi đóng (getReturnFocus)
// 2026-12-29: lớp nền của Modal luôn phủ kín, dù trang cha có space-y
// 2026-12-28: Modal có kiểu trượt từ dưới lên (isSheet); bẫy focus bỏ qua phần đang gập
// 2026-12-25: tách buttonClass để link trông như nút; ClipboardButton đổi được chữ
// 2026-12-24: màu theo vai trò; viền focus dùng quy tắc chung trong index.css; thanh tiến độ một màu
// 2026-12-24: Modal không cao hơn phần còn lại của màn hình thấp
// 2026-12-23: Modal nằm dưới dòng báo chờ (--notice-height)
// 2026-12-23: Modal có isBusy: không đóng được và khóa mọi ô nhập khi đang lưu
// 2026-12-18: gỡ DifficultyBadge và VerdictBadge

import React from 'react';
import { Check, Copy, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types/api';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover shadow-sm',
  secondary: 'bg-raised text-ink hover:bg-line',
  outline: 'border border-line-strong bg-surface text-ink-soft hover:bg-line/60',
  ghost: 'text-ink-soft hover:bg-line/60 hover:text-ink',
  danger: 'bg-danger-fill text-white hover:brightness-90 shadow-sm',
  success: 'bg-success-fill text-white hover:brightness-90 shadow-sm',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-4 text-sm rounded-lg gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
};

/** Also for a link that looks like a button: a button inside a link would be two stops for the Tab key. */
export const buttonClass = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) =>
  cn(
    'inline-flex items-center justify-center font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className
  );

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={buttonClass(variant, size, className)} {...props} />
  )
);
Button.displayName = 'Button';

export function ClipboardButton({
  text,
  title,
  className,
  label = 'Sao chép',
  failedLabel = 'Không thể sao chép',
}: {
  text: string;
  title: string;
  className?: string;
  label?: string;
  failedLabel?: string;
}) {
  const [status, setStatus] = React.useState<'idle' | 'copied' | 'failed'>('idle');

  React.useEffect(() => {
    if (status !== 'copied') return;
    const timeout = window.setTimeout(() => setStatus('idle'), 1800);
    return () => window.clearTimeout(timeout);
  }, [status]);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copyText()}
      title={title}
      className={cn('inline-flex max-w-full items-center gap-1', className)}
    >
      {status === 'copied'
        ? <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
        : <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span role="status">
        {status === 'copied' ? 'Đã sao chép' : status === 'failed' ? failedLabel : label}
      </span>
    </button>
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-line bg-surface shadow-sm',
        className
      )}
      {...props}
    />
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[84px] w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted disabled:opacity-50',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink',
      className
    )}
    {...props}
  />
));
Select.displayName = 'Select';

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-raised', className)}>
      <div
        className="h-full rounded-full bg-accent-text transition-all duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const map: Record<UserRole, { label: string; cls: string }> = {
    Learner: {
      label: 'Người học',
      cls: 'bg-raised text-ink-soft',
    },
    Author: {
      label: 'Tác giả',
      cls: 'bg-accent-soft text-accent-text',
    },
    Admin: {
      label: 'Quản trị',
      cls: 'bg-info-soft text-info',
    },
  };
  const cfg = map[role];
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium', cfg.cls)}>
      {cfg.label}
    </span>
  );
}

/** The open dialogs, the last one on top. Only that one listens to the keys. */
const openModals: string[] = [];

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-3xl',
  isBusy = false,
  isSheet = false,
  closesOutside = isSheet,
  hasPanes = false,
  fitsContent = false,
  actions,
  getReturnFocus,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
  /** While something is being saved: the dialog cannot be closed and nothing in it can be changed. */
  isBusy?: boolean;
  /** Slides up from the bottom of the screen, for something to pick on a phone. */
  isSheet?: boolean;
  /** A click next to it closes it. For something to look at, never for a form. */
  closesOutside?: boolean;
  /** Always as high as it may be, and the whole screen below `lg`. The children fill it and scroll on their own. */
  hasPanes?: boolean;
  /** With `hasPanes`, from `lg` on: only as high as what is in it. Its top stays where it is without this. */
  fitsContent?: boolean;
  /** Between the title and the close button. */
  actions?: React.ReactNode;
  /** Where the focus goes when it closes. Without it, back to what opened the dialog. */
  getReturnFocus?: () => HTMLElement | null | undefined;
}) {
  const returnFocus = React.useRef(getReturnFocus);
  React.useEffect(() => {
    returnFocus.current = getReturnFocus;
  });
  const titleId = React.useId();
  const panelRef = React.useRef<HTMLDivElement>(null);

  // Before the effects below, and before anything is painted.
  React.useLayoutEffect(() => {
    if (!open) return;
    // Over the ones that are open already, wherever it is in the page.
    if (openModals.length > 0) panelRef.current!.parentElement!.style.zIndex = String(50 + openModals.length);
    openModals.push(titleId);
    return () => void openModals.splice(openModals.indexOf(titleId), 1);
  }, [open, titleId]);

  React.useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    panelRef.current?.focus();
    return () => {
      const next = returnFocus.current?.() ?? opener;
      if (next instanceof HTMLElement && next.isConnected) next.focus();
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const panel = panelRef.current;
      if (!panel || openModals[openModals.length - 1] !== titleId) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!isBusy) onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const tabStops = Array.from(panel.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]'
      )).filter(element =>
        element.tabIndex >= 0 &&
        !element.matches(':disabled') &&
        element.getClientRects().length > 0 &&
        // Browsers can give a size to what is inside a closed <details>.
        !element.matches('details:not([open]) > :not(summary) *')
      );
      const first = tabStops[0];
      const last = tabStops[tabStops.length - 1];
      const active = document.activeElement;
      if (!first || !panel.contains(active) || active === panel || active === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last ?? panel : first ?? panel).focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, isBusy, titleId]);

  if (!open) return null;

  return (
    <div
      onClick={(event) => {
        if (closesOutside && !isBusy && event.target === event.currentTarget) onClose();
      }}
      className={cn(
        // A `space-y-*` on the parent must not push it down.
        '!m-0 fixed inset-0 top-[var(--notice-height)] z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm',
        isSheet && 'items-end p-0 pt-12',
        // From the top and not centered, so that what is in its header stays in place when the height changes.
        hasPanes && 'p-0 lg:items-start lg:p-4 lg:pt-[max(1rem,5vh)]'
      )}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'w-full rounded-2xl border border-line bg-surface shadow-2xl max-h-[min(90vh,100%)] flex flex-col',
          isSheet && 'max-h-full rounded-b-none pb-[env(safe-area-inset-bottom)] motion-safe:animate-sheet',
          hasPanes &&
            'h-full max-h-full max-w-none rounded-none border-0 pb-[env(safe-area-inset-bottom)] lg:h-[min(90vh,100%)] lg:rounded-2xl lg:border lg:pb-0',
          fitsContent && 'lg:h-auto lg:max-h-[min(90vh,100%)] lg:min-h-[16rem]',
          maxWidth
        )}
      >
        <div
          className={cn(
            'flex items-center justify-between gap-3 px-5 py-4 border-b border-line',
            actions && 'flex-wrap gap-y-1 px-4 py-2'
          )}
        >
          <h3 id={titleId} className="min-w-0 break-words text-base font-semibold text-ink">{title}</h3>
          {isBusy && (
            <p role="status" className="ml-auto text-sm text-ink-soft">
              Đang lưu, vui lòng đợi
            </p>
          )}
          {actions}
          <button
            onClick={onClose}
            disabled={isBusy}
            aria-label="Đóng hộp thoại"
            className={cn(
              'shrink-0 p-1.5 rounded-lg text-ink-muted hover:bg-raised disabled:opacity-50 disabled:pointer-events-none',
              isSheet && '-my-2 p-3.5',
              actions && 'p-3.5 lg:p-2.5'
            )}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div
          className={cn(
            'scroll-box scroll-p-2 rounded-b-2xl p-5 overflow-y-auto',
            isSheet && 'overscroll-contain rounded-b-none p-3',
            hasPanes && 'flex min-h-0 flex-1 flex-col overflow-hidden p-0'
          )}
        >
          <fieldset disabled={isBusy} className={cn('min-w-0', hasPanes && 'flex min-h-0 flex-1 flex-col')}>
            {children}
          </fieldset>
        </div>
      </div>
    </div>
  );
}
