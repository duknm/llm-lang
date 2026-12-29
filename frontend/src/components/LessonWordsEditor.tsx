// LỊCH SỬ THAY ĐỔI
// 2026-12-29: đang sửa dở mà rời trang (Back, menu, đăng xuất, đóng tab) thì hỏi trước
// 2026-12-28: chuyển phần làm sạch một từ sang cleanWord
// 2026-12-28: itemErrorMessages nhận nhãn theo từng danh sách
// 2026-12-26: nhãn hai cột chữ theo tên dạng chữ của ngôn ngữ; ô dạng thứ hai có lang và font riêng
// 2026-12-24: gửi lại id của từ; hỏi trước khi lưu nếu có từ bị xóa, vì thẻ ôn của người học sẽ mất
// 2026-12-24: nhiều lỗi khi lưu là một danh sách ul
// 2026-12-24: màu theo vai trò, câu báo lỗi có icon
// 2026-12-24: networkMode đặt chung trong App
// 2026-12-23: khóa cửa sổ khi đang lưu; không lưu khi khung Nhập nhanh còn nội dung
// 2026-12-23: tạo file

import { memo, useCallback, useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { apiClient, getUserErrorMessage, itemErrorMessages } from '@/api/client';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Modal } from '@/components/ui/primitives';
import { WordImportPanel } from '@/components/WordImportPanel';
import { useLeaveGuard } from '@/lib/leaveGuard';
import { cleanWord, matchSavedWords, MAX_WORDS, WORD_LIMITS } from '@/lib/lessonWords';
import { languageTextProps } from '@/lib/utils';
import { textAltLanguage, wordFormNames } from '@/lib/wordForms';
import type { Language, LessonWord, ManageLessonWord, ManageLessonWords } from '@/types/api';

const saveKey = (lessonId: string) => ['save-lesson-words', lessonId];

type Column = keyof LessonWord;
type WordRow = Record<Column, string> & { key: number; id?: string };

const MAX_LISTED_WORDS = 5;

const COLUMNS: { column: Column; label: string; isRequired?: boolean; isForeign?: boolean }[] = [
  { column: 'text', label: 'Từ', isRequired: true, isForeign: true },
  { column: 'reading', label: 'Phiên âm' },
  { column: 'meaningVi', label: 'Nghĩa', isRequired: true },
  { column: 'example', label: 'Ví dụ', isForeign: true },
  { column: 'textAlt', label: 'Dạng chữ thứ hai', isForeign: true },
];

/** Names the form each column is for, so that authors do not swap them. Other languages keep the general labels. */
function columnLabel(column: Column, label: string, language: Language | undefined): string {
  const names = wordFormNames(language);
  if (!names) return label;
  return column === 'text' ? `${label} (${names.text})` : column === 'textAlt' ? names.textAlt : label;
}

const toRow = (word: ManageLessonWord, key: number): WordRow => ({
  key,
  id: word.id,
  text: word.text,
  textAlt: word.textAlt ?? '',
  reading: word.reading ?? '',
  meaningVi: word.meaningVi,
  example: word.example ?? '',
});

const toWord = (row: WordRow): ManageLessonWord => ({ id: row.id, ...cleanWord(row) });

function confirmRemoval(removed: LessonWord[]): boolean {
  const names = removed.slice(0, MAX_LISTED_WORDS).map((word) => word.text).join(', ');
  const others = removed.length > MAX_LISTED_WORDS ? ` và ${removed.length - MAX_LISTED_WORDS} từ khác` : '';
  return window.confirm(
    `Lưu sẽ xóa ${removed.length} từ khỏi bài: ${names}${others}.\n\n` +
      'Thẻ ôn của người học cho các từ này sẽ mất, không lấy lại được. Vẫn lưu?'
  );
}

/** Memoized: a full list has 1000 inputs, and typing changes one row. */
const WordRowEditor = memo(function WordRowEditor({
  row,
  number,
  isLast,
  language,
  onChange,
  onMove,
  onDelete,
}: {
  row: WordRow;
  number: number;
  isLast: boolean;
  language: Language | undefined;
  onChange: (key: number, column: Column, value: string) => void;
  onMove: (key: number, offset: 1 | -1) => void;
  onDelete: (key: number) => void;
}) {
  return (
    <tr>
      <th scope="row" className="pr-2 text-right text-xs font-normal text-ink-muted">
        {number}
      </th>
      {COLUMNS.map(({ column, label, isRequired, isForeign }) => (
        <td key={column} className="p-1">
          <Input
            {...(isForeign
              ? languageTextProps(column === 'textAlt' && language ? textAltLanguage(language) : language)
              : {})}
            aria-label={`Dòng ${number}: ${columnLabel(column, label, language)}`}
            required={isRequired}
            maxLength={WORD_LIMITS[column]}
            value={row[column]}
            onChange={(e) => onChange(row.key, column, e.target.value)}
          />
        </td>
      ))}
      <td className="whitespace-nowrap">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-2"
          aria-label={`Đưa dòng ${number} lên`}
          disabled={number === 1}
          onClick={() => onMove(row.key, -1)}
        >
          <ArrowUp className="w-4 h-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-2"
          aria-label={`Đưa dòng ${number} xuống`}
          disabled={isLast}
          onClick={() => onMove(row.key, 1)}
        >
          <ArrowDown className="w-4 h-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="px-2 text-danger hover:text-danger"
          aria-label={`Xóa dòng ${number}`}
          onClick={() => onDelete(row.key)}
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </td>
    </tr>
  );
});

function WordsForm({
  lessonId,
  saved,
  language,
  onDirty,
  onDone,
}: {
  lessonId: string;
  saved: ManageLessonWords;
  language: Language | undefined;
  /** Must be stable, or every row renders again on each key press. */
  onDirty: () => void;
  onDone: (message: string) => void;
}) {
  const [rows, setRows] = useState(() => saved.words.map(toRow));
  const nextKey = useRef(rows.length);
  const [hasPendingImport, setHasPendingImport] = useState(false);
  const [isImportForgotten, setIsImportForgotten] = useState(false);

  const save = useMutation({
    mutationKey: saveKey(lessonId),
    mutationFn: (words: ManageLessonWord[]) => apiClient.saveLessonWords(lessonId, { version: saved.version, words }),
    onSuccess: () => onDone('Đã lưu từ vựng.'),
  });

  const update = useCallback(
    (change: (prev: WordRow[]) => WordRow[]) => {
      onDirty();
      setRows(change);
    },
    [onDirty]
  );
  const changeCell = useCallback(
    (key: number, column: Column, value: string) =>
      update((prev) => prev.map((row) => (row.key === key ? { ...row, [column]: value } : row))),
    [update]
  );
  const move = useCallback(
    (key: number, offset: 1 | -1) =>
      update((prev) => {
        const index = prev.findIndex((row) => row.key === key);
        const next = [...prev];
        [next[index], next[index + offset]] = [next[index + offset], next[index]];
        return next;
      }),
    [update]
  );
  const remove = useCallback((key: number) => update((prev) => prev.filter((row) => row.key !== key)), [update]);

  return (
    <div className="space-y-4">
      {/* Outside the form: Enter in this panel must not save the words. */}
      <WordImportPanel
        existing={rows.map(toWord)}
        language={language}
        onDirty={onDirty}
        onPendingChange={setHasPendingImport}
        onImport={(words, replace) => {
          const added = words.map((word) => toRow(word, nextKey.current++));
          update((prev) => (replace ? added : [...prev, ...added]));
        }}
      />

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setIsImportForgotten(hasPendingImport);
          if (hasPendingImport || save.isPending) return;
          const { words, removed } = matchSavedWords(saved.words, rows.map(toWord));
          if (removed.length === 0 || confirmRemoval(removed)) save.mutate(words);
        }}
      >
        {rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-ink-muted">Bài này chưa có từ nào.</p>
        ) : (
          <div className="-mx-1 scroll-p-1 scroll-pr-9 overflow-x-auto p-1">
            <table className="w-full min-w-[52rem] text-sm">
              <thead className="text-left text-xs">
                <tr>
                  <th scope="col">
                    <span className="sr-only">Số thứ tự</span>
                  </th>
                  {COLUMNS.map(({ column, label, isRequired }) => (
                    <th key={column} scope="col" className="px-1 font-semibold">
                      {columnLabel(column, label, language)}
                      {isRequired && ' *'}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <WordRowEditor
                    key={row.key}
                    row={row}
                    number={index + 1}
                    isLast={index === rows.length - 1}
                    language={language}
                    onChange={changeCell}
                    onMove={move}
                    onDelete={remove}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {isImportForgotten && hasPendingImport && (
          <StatusText tone="danger" role="alert">
            Chưa lưu: khung "Nhập nhanh" còn từ chưa đưa vào bảng. Hãy bấm "Nhập" để đưa vào bảng, hoặc "Xóa nội dung" để
            bỏ.
          </StatusText>
        )}
        {save.error && (
          <StatusText tone="danger" role="alert">
            <ul className="space-y-1">
              {itemErrorMessages(save.error, 'Không lưu được từ vựng. Vui lòng thử lại.', { words: 'Dòng' }).map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </StatusText>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={rows.length >= MAX_WORDS}
              onClick={() => {
                const key = nextKey.current++;
                update((prev) => [...prev, { key, text: '', textAlt: '', reading: '', meaningVi: '', example: '' }]);
              }}
            >
              <Plus className="w-4 h-4" /> Thêm từ
            </Button>
            <span className="text-xs text-ink-muted">
              {rows.length}/{MAX_WORDS} từ
            </span>
          </div>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu...' : 'Lưu từ vựng'}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Edits all words of one lesson. Mount it to open it. */
export function LessonWordsEditor({
  lesson,
  language,
  onClose,
  onDone,
}: {
  lesson: { id: string; title: string };
  language: Language | undefined;
  onClose: () => void;
  /** Called with a message after the words were saved. */
  onDone: (message: string) => void;
}) {
  const [isDirty, setIsDirty] = useState(false);
  const isSaving = useIsMutating({ mutationKey: saveKey(lesson.id) }) > 0;
  const markDirty = useCallback(() => setIsDirty(true), []);
  // Loaded once per opening: a background reload must not replace what is being typed.
  const words = useQuery({
    queryKey: ['manage-lesson-words', lesson.id],
    queryFn: () => apiClient.getManageLessonWords(lesson.id),
    staleTime: Infinity,
    gcTime: 0,
  });
  useLeaveGuard(isDirty, () => 'Từ vựng chưa lưu, rời trang là mất phần vừa sửa. Vẫn rời đi?');

  return (
    <Modal
      open
      onClose={() => {
        if (!isDirty || window.confirm('Đóng mà không lưu từ vựng?')) onClose();
      }}
      title={`Từ vựng: ${lesson.title}`}
      maxWidth="max-w-6xl"
      isBusy={isSaving}
    >
      {words.isLoading ? (
        <p role="status" className="py-8 text-center text-sm text-ink-muted">
          Đang tải từ vựng...
        </p>
      ) : !words.data ? (
        <div className="py-8 text-center space-y-3">
          <StatusText tone="danger" role="alert" className="justify-center">
            {getUserErrorMessage(words.error, 'Không tải được từ vựng.')}
          </StatusText>
          <Button variant="outline" size="sm" disabled={words.isFetching} onClick={() => void words.refetch()}>
            Tải lại
          </Button>
        </div>
      ) : (
        <WordsForm lessonId={lesson.id} saved={words.data} language={language} onDirty={markDirty} onDone={onDone} />
      )}
    </Modal>
  );
}
