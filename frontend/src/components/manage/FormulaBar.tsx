// LỊCH SỬ THAY ĐỔI
// 2026-12-30: báo lý do khi không chèn được, lời báo mất khi chữ thay đổi
// 2026-12-30: tạo file, hàng nút chèn mẫu công thức vào ô đang gõ của trình soạn quiz

import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '@/components/ui/primitives';
import { FORMULA_TEMPLATES, formulaHtml, insertTemplate } from '@/lib/formulas';
import type { FormulaTemplate } from '@/lib/formulas';
import { useHeightVariable } from '@/lib/heightVariable';

type Field = HTMLInputElement | HTMLTextAreaElement;

const SIGNS = FORMULA_TEMPLATES.map(({ sign }) => formulaHtml(sign, false) ?? '');

/** Replaces a part of the text as if it was typed, so that Ctrl+Z takes it back and React hears about it. */
function typeInto(field: Field, from: number, to: number, text: string) {
  field.focus();
  field.setSelectionRange(from, to);
  // Deprecated, but nothing else keeps the undo history of a field.
  if (document.execCommand?.('insertText', false, text)) return;
  field.setRangeText(text, from, to, 'end');
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Puts formulas into the fields next to it that take them (`data-takes-formula`, see FieldProblem): into the one that
 * had the focus last, or else the first. One tab stop, the arrow keys go through the buttons.
 */
export function FormulaBar() {
  const rootRef = useHeightVariable('--formula-bar-height');
  const lastField = useRef<Field | null>(null);
  const [current, setCurrent] = useState(0);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    const section = rootRef.current!.parentElement!;
    const remember = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && target.matches('[data-takes-formula]')) lastField.current = target as Field;
    };
    const forget = () => setRefusal(null);
    section.addEventListener('focusin', remember);
    section.addEventListener('input', forget);
    return () => {
      section.removeEventListener('focusin', remember);
      section.removeEventListener('input', forget);
    };
  }, [rootRef]);

  const insert = (template: FormulaTemplate) => {
    const section = rootRef.current!.parentElement!;
    const used = lastField.current?.isConnected ? lastField.current : null;
    const field = used ?? section.querySelector<Field>('[data-takes-formula]');
    if (!field) return;
    // Nobody has put a cursor into it yet: at its end.
    const [start, end] = [used?.selectionStart ?? field.value.length, used?.selectionEnd ?? field.value.length];
    const change = insertTemplate(field.value, start, end, template);
    if ('refusal' in change) return setRefusal(change.refusal);
    const { from, to, insert: text, cursor } = change;
    // The field would cut it off in the middle.
    if (field.maxLength >= 0 && field.value.length - (to - from) + text.length > field.maxLength) {
      return setRefusal(`Ô này chỉ nhận tối đa ${field.maxLength} ký tự, không còn chỗ cho công thức.`);
    }
    setRefusal(null);
    typeInto(field, from, to, text);
    field.setSelectionRange(cursor, cursor);
  };

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = FORMULA_TEMPLATES.length - 1;
    const next = { ArrowLeft: Math.max(current - 1, 0), ArrowRight: Math.min(current + 1, last), Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.querySelectorAll('button')[next].focus();
  };

  return (
    // Not sticky on a very low screen, such as a phone on its side: it would leave no room for the field.
    <div
      ref={rootRef}
      className="formula-bar sticky top-[calc(var(--notice-height)+var(--header-height)+var(--page-bar-height))] z-10 -mx-1 border-b border-line bg-page px-1 py-1 md:top-0 [@media(max-height:420px)]:static"
    >
      <div role="toolbar" aria-label="Chèn công thức" onKeyDown={move} className="flex gap-1 overflow-x-auto p-1 md:flex-wrap">
        {FORMULA_TEMPLATES.map((template, index) => (
          <Button
            key={template.name}
            type="button"
            variant="outline"
            aria-label={template.name}
            title={template.name}
            tabIndex={index === current ? 0 : -1}
            className="h-11 min-w-11 shrink-0 px-2 md:h-9 md:min-w-9"
            // The field keeps the focus, and a phone its keyboard.
            onMouseDown={(e) => e.preventDefault()}
            onFocus={() => setCurrent(index)}
            onClick={() => insert(template)}
          >
            <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: SIGNS[index] }} />
          </Button>
        ))}
      </div>
      <p role="status" className="px-1 pb-1 text-xs text-danger empty:hidden">{refusal}</p>
    </div>
  );
}
