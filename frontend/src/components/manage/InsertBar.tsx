// LỊCH SỬ THAY ĐỔI
// 2026-12-30: đổi tên từ FormulaBar; thêm chèn hình bằng nút, dán, kéo thả
// 2026-12-30: báo lý do khi không chèn được, lời báo mất khi chữ thay đổi
// 2026-12-30: tạo file, hàng nút chèn mẫu công thức vào ô đang gõ của trình soạn quiz

import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { FORMULA_TEMPLATES, formulaHtml, insertTemplate } from '@/lib/formulas';
import type { FormulaTemplate } from '@/lib/formulas';
import { useHeightVariable } from '@/lib/heightVariable';
import { filesOf } from '@/lib/pictureUpload';
import type { PictureUploads } from '@/lib/pictureUpload';
import { typeInto } from '@/lib/typeInto';
import type { TextField } from '@/lib/typeInto';
import { cn } from '@/lib/utils';

const SIGNS = FORMULA_TEMPLATES.map(({ sign }) => formulaHtml(sign, false) ?? '');

const FIELDS = '[data-takes-inserts]';

/**
 * Puts pictures and formulas into the fields next to it that take them (`data-takes-inserts`, see FieldProblem): into the
 * one that had the focus last, or else the first. Pictures can also be pasted into a field or dropped on it. The formulas
 * are one tab stop, the arrow keys go through the buttons.
 */
export function InsertBar({ pictures, hasFormulas = false, isSticky = true }: {
  pictures: PictureUploads;
  hasFormulas?: boolean;
  isSticky?: boolean;
}) {
  const rootRef = useHeightVariable('--insert-bar-height');
  const lastField = useRef<TextField | null>(null);
  /** Those with a cursor that someone has put there. */
  const usedFields = useRef(new WeakSet<Element>());
  const fileRef = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(0);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    const section = rootRef.current!.parentElement!;
    const remember = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement) || !target.matches(FIELDS)) return;
      lastField.current = target as TextField;
      usedFields.current.add(target);
    };
    const forget = () => setRefusal(null);
    section.addEventListener('focusin', remember);
    section.addEventListener('input', forget);
    return () => {
      section.removeEventListener('focusin', remember);
      section.removeEventListener('input', forget);
    };
  }, [rootRef]);

  const findField = () => {
    const used = lastField.current?.isConnected ? lastField.current : null;
    return { used, field: used ?? rootRef.current!.parentElement!.querySelector<TextField>(FIELDS) };
  };

  const insertPictures = useRef(pictures.insert);
  useEffect(() => {
    insertPictures.current = pictures.insert;
  });
  useEffect(() => {
    const section = rootRef.current!.parentElement!;
    const fieldAt = ({ target }: Event) =>
      target instanceof HTMLElement && !target.matches(':disabled') ? target.closest<TextField>(FIELDS) : null;
    const paste = (event: ClipboardEvent) => {
      const field = fieldAt(event);
      const files = filesOf(event.clipboardData);
      // Word and Excel also put a picture of the text there. The text is what is meant.
      if (!field || !files?.length || event.clipboardData!.getData('text/plain').trim()) return;
      event.preventDefault();
      void insertPictures.current(field, files);
    };
    // What misses the fields is stopped by usePictureUploads.
    const drag = (event: DragEvent) => {
      const field = fieldAt(event);
      if (!field || !event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      if (event.type === 'dragover') event.dataTransfer.dropEffect = 'copy';
      else void insertPictures.current(field, filesOf(event.dataTransfer) ?? [], !usedFields.current.has(field));
    };
    section.addEventListener('paste', paste);
    section.addEventListener('dragover', drag);
    section.addEventListener('drop', drag);
    return () => {
      section.removeEventListener('paste', paste);
      section.removeEventListener('dragover', drag);
      section.removeEventListener('drop', drag);
    };
  }, [rootRef]);

  const insert = (template: FormulaTemplate) => {
    const { used, field } = findField();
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
      className={cn(
        isSticky &&
          'insert-bar sticky top-[calc(var(--notice-height)+var(--header-height)+var(--page-bar-height))] z-10 -mx-1 border-b border-line bg-page px-1 py-1 md:top-0 [@media(max-height:420px)]:static'
      )}
    >
      <div className="flex items-start gap-1">
        <Button
          type="button"
          variant="outline"
          className="m-1 h-11 shrink-0 px-3 md:h-9"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => fileRef.current!.click()}
        >
          <ImagePlus aria-hidden="true" className="h-4 w-4" /> Chèn hình
        </Button>
        {/* Without `capture`, a phone offers both its pictures and its camera. */}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          aria-label="Chọn hình để chèn"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            // The same file again must be a change, too.
            e.target.value = '';
            const { used, field } = findField();
            if (field && files.length > 0) void pictures.insert(field, files, !used);
          }}
        />
        {hasFormulas && (
          <div role="toolbar" aria-label="Chèn công thức" onKeyDown={move} className="flex min-w-0 gap-1 overflow-x-auto p-1 md:flex-wrap">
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
        )}
      </div>
      <p role="status" className="px-1 pb-1 text-xs text-danger empty:hidden">{refusal}</p>
    </div>
  );
}
