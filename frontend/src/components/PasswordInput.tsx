// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, ô mật khẩu có nút hiện chữ đang gõ

import { useEffect, useRef, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { flushSync } from 'react-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/primitives';

/** A password that can be shown while it is typed. Hidden again when its form is submitted. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  const [isShown, setIsShown] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const Icon = isShown ? EyeOff : Eye;

  useEffect(() => {
    // Browsers save what was in a password field, so it must be one again before the page sends anything.
    const form = inputRef.current?.form;
    const hide = () => flushSync(() => setIsShown(false));
    form?.addEventListener('submit', hide);
    return () => form?.removeEventListener('submit', hide);
  }, []);

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        type={isShown ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...props}
        className="pr-11"
      />
      {/* Taller than the field: 44px to tap. */}
      <button
        type="button"
        aria-label="Hiện mật khẩu"
        aria-pressed={isShown}
        // Keeps the focus where it is, so the keyboard of a phone stays open.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setIsShown(!isShown)}
        className="absolute -inset-y-1 right-0 flex w-11 items-center justify-center rounded-lg text-ink-muted hover:text-ink focus-visible:-outline-offset-4"
      >
        <Icon aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
