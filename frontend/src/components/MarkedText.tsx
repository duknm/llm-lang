// LỊCH SỬ THAY ĐỔI
// 2026-12-30: hiện công thức $...$ và $$...$$ bằng KaTeX
// 2026-12-28: tạo file

import { Fragment, createElement, memo } from 'react';
import type { ReactNode } from 'react';
import 'katex/dist/katex.min.css';
import { formulaHtml, hasFormulas, splitFormulas } from '@/lib/formulas';

const ELEMENTS: Record<string, 'u' | 'strong'> = { u: 'u', b: 'strong' };
const MARK = /(\[\/?[ub]\])/;

/** True when the text holds a formula, or a mark, also one without its pair. */
export const hasMarks = (text: string) => MARK.test(text) || hasFormulas(text);

/**
 * One line to read out for a text with a formula. The numbers of a drawn fraction have nothing between them, so 1/2 could
 * sound like 12; its code cannot.
 */
export const formulaLabel = (text: string) =>
  splitFormulas(text).map((piece) => piece.text?.split(MARK).filter((part) => !MARK.test(part)).join('') ?? piece.tex).join('');

/** Memoized: a long formula takes a while to draw, and the text around it changes with every letter. */
const Formula = memo(function Formula({ tex, isBlock }: { tex: string; isBlock: boolean }) {
  const html = formulaHtml(tex, isBlock);
  if (html === null) return isBlock ? `$$${tex}$$` : `$${tex}$`;
  // The only HTML in a quiz text. KaTeX has made it, and escapes what the author wrote.
  return <span className={isBlock ? 'formula-block' : 'formula'} dangerouslySetInnerHTML={{ __html: html }} />;
});

/**
 * Quiz text with formulas, and with [u]underlined[/u] and [b]bold[/b] parts, which may be nested. What is in a formula
 * belongs to it, also a [b]. A mark without its pair is shown as it was written, and so is any HTML.
 */
export function MarkedText({ text }: { text: string }) {
  const open: { mark: string; children: ReactNode[] }[] = [{ mark: '', children: [] }];
  const add = (...nodes: ReactNode[]) => open[open.length - 1].children.push(...nodes);
  /** The innermost mark turned out to have no pair. */
  const giveUp = () => {
    const { mark, children } = open.pop()!;
    add(`[${mark}]`, ...children);
  };

  const addText = (part: string) => {
    const [, slash, mark] = /^\[(\/?)([ub])\]$/.exec(part) ?? [];
    const opened = mark ? open.map((o) => o.mark).lastIndexOf(mark) : -1;
    if (mark && !slash) open.push({ mark, children: [] });
    else if (opened < 0) add(part);
    else {
      while (open.length - 1 > opened) giveUp();
      const { children } = open.pop()!;
      add(createElement(ELEMENTS[mark], null, ...children));
    }
  };

  for (const piece of splitFormulas(text)) {
    if (piece.text === null) add(<Formula tex={piece.tex} isBlock={piece.isBlock} />);
    else piece.text.split(MARK).forEach(addText);
  }
  while (open.length > 1) giveUp();
  return createElement(Fragment, null, ...open[0].children);
}
