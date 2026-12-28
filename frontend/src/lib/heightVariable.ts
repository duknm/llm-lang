// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, tách từ SlowRequestNotice để thanh dưới màn hình dùng chung

import { useLayoutEffect, useRef } from 'react';

/**
 * Keeps a CSS variable equal to the height of an element that sticks to an edge of the screen: 0 while the element is
 * hidden or does not stick. Measured, because the text takes more lines on a narrow screen or with a large font.
 */
export function useHeightVariable(name: `--${string}`) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      const isSticky = getComputedStyle(element).position === 'sticky';
      root.style.setProperty(name, `${isSticky ? element.getBoundingClientRect().height : 0}px`);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty(name);
    };
  }, [name]);

  return ref;
}
