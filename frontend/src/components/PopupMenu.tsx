// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, nút mở danh sách nút hoặc link

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

/** For what is inside: buttons and links look the same. */
export const popupItemClass = (className?: string) =>
  buttonClass('ghost', 'md', cn('h-auto min-h-11 w-full justify-start py-2 text-left focus-visible:-outline-offset-2 md:min-h-9', className));

/** A button that opens a list of buttons or links. Choosing one, Escape or a click elsewhere closes it. */
export function PopupMenu({
  label,
  trigger,
  triggerClassName,
  align = 'right',
  children,
}: {
  /** Name of the button, when `trigger` has no text of its own. */
  label?: string;
  trigger: ReactNode;
  triggerClassName: string;
  align?: 'left' | 'right';
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: Event) => {
      if (!boxRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    // Tab leads out of it.
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    // Before anything the item opens, which will give the focus back to where it was.
    triggerRef.current?.focus();
  };

  return (
    <div
      ref={boxRef}
      className="relative min-w-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isOpen) close();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {isOpen && (
        <div
          onClick={(event) => {
            if (event.target !== event.currentTarget) close();
          }}
          className={cn(
            'absolute top-full z-30 mt-1 max-h-[min(24rem,60dvh)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-line-strong bg-surface p-1.5 shadow-2xl',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
