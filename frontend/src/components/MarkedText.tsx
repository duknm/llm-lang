// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

import { Fragment, createElement } from 'react';
import type { ReactNode } from 'react';

const ELEMENTS: Record<string, 'u' | 'strong'> = { u: 'u', b: 'strong' };
const MARK = /(\[\/?[ub]\])/;

/** True when the text holds a mark, also one without its pair. */
export const hasMarks = (text: string) => MARK.test(text);

/**
 * Quiz text with [u]underlined[/u] and [b]bold[/b] parts, which may be nested. A mark without its pair is shown as it
 * was written, and so is any HTML.
 */
export function MarkedText({ text }: { text: string }) {
  const open: { mark: string; children: ReactNode[] }[] = [{ mark: '', children: [] }];
  const add = (...nodes: ReactNode[]) => open[open.length - 1].children.push(...nodes);
  /** The innermost mark turned out to have no pair. */
  const giveUp = () => {
    const { mark, children } = open.pop()!;
    add(`[${mark}]`, ...children);
  };

  for (const part of text.split(MARK)) {
    const [, slash, mark] = /^\[(\/?)([ub])\]$/.exec(part) ?? [];
    const opened = mark ? open.map((o) => o.mark).lastIndexOf(mark) : -1;
    if (mark && !slash) open.push({ mark, children: [] });
    else if (opened < 0) add(part);
    else {
      while (open.length - 1 > opened) giveUp();
      const { children } = open.pop()!;
      add(createElement(ELEMENTS[mark], null, ...children));
    }
  }
  while (open.length > 1) giveUp();
  return createElement(Fragment, null, ...open[0].children);
}
