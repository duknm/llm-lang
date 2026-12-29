// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nhãn có ô chọn xuống dòng được; khóa ô chọn trang tính khi đang đọc file khác
// 2026-12-29: nhập từ file Excel, chọn trang tính
// 2026-12-26: nhãn hai cột chữ theo tên dạng chữ của ngôn ngữ; dạng thứ hai có lang và font riêng
// 2026-12-24: màu theo vai trò; dùng StatusText chung, mọi câu báo có icon
// 2026-12-23: chọn được dấu phân cách và dòng tiêu đề; nút xóa nội dung; file lỗi không làm mất nội dung, file chọn sau thắng
// 2026-12-23: tạo file

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { StatusText } from '@/components/StatusText';
import { Button, Select, Textarea } from '@/components/ui/primitives';
import { MAX_WORDS } from '@/lib/lessonWords';
import { languageTextProps, officeErrorMessage } from '@/lib/utils';
import { textAltLanguage, wordFormNames } from '@/lib/wordForms';
import { decodeCsv, MAX_CSV_BYTES, MAX_WORD_SHEET_BYTES, parseWords, readWordRows, SAMPLE_CSV, skipRepeated } from '@/lib/wordCsv';
import type { Delimiter, ReadOptions } from '@/lib/wordCsv';
import type { WordSheet } from '@/lib/wordSheet';
import type { Language, LessonWord } from '@/types/api';

const PREVIEW_ROWS = 5;
const MAX_LISTED_ERRORS = 20;

const DELIMITERS: { value: Delimiter; label: string }[] = [
  { value: ',', label: 'Phẩy' },
  { value: ';', label: 'Chấm phẩy' },
  { value: '\t', label: 'Tab' },
];

const NOT_UTF8 =
  'File này không phải UTF-8 nên chữ sẽ bị hỏng. Trong Excel, chọn Lưu thành (Save As) → "CSV UTF-8 (Comma delimited)" rồi chọn lại file.';

/** Reads words from a CSV or Excel file or pasted cells, shows what was understood, then hands the words over. */
export function WordImportPanel({
  existing,
  language,
  onDirty,
  onPendingChange,
  onImport,
}: {
  /** The words in the table now. */
  existing: LessonWord[];
  language: Language | undefined;
  onDirty: () => void;
  /** Tells whether the panel holds text that is not in the table yet. Must be stable. */
  onPendingChange: (isPending: boolean) => void;
  onImport: (words: LessonWord[], replace: boolean) => void;
}) {
  const [source, setSource] = useState('');
  /** An Excel file, instead of `source`. */
  const [workbook, setWorkbook] = useState<{ name: string; sheets: WordSheet[]; sheet: string } | null>(null);
  /** What the author chose instead of the detected way to read this text. */
  const [options, setOptions] = useState<ReadOptions>({});
  const [isReadingFile, setIsReadingFile] = useState(false);
  /** Counts changes of the text, so that a file read slowly does not replace something newer. */
  const latestChange = useRef(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [replace, setReplace] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);

  const parsed = useMemo(() => {
    const sheet = workbook?.sheets.find(({ name }) => name === workbook.sheet);
    return sheet ? { ...readWordRows(sheet.records, options.hasHeader), delimiter: null } : parseWords(source, options);
  }, [source, workbook, options]);
  const { words, repeatedLines } = skipRepeated(parsed.rows, replace ? [] : existing);
  const total = words.length + (replace ? 0 : existing.length);

  const names = wordFormNames(language);

  const hasContent = workbook !== null || source.trim() !== '';
  const isPending = isReadingFile || hasContent;
  useEffect(() => onPendingChange(isPending), [isPending, onPendingChange]);

  const changeSource = (text: string) => {
    latestChange.current++;
    setIsReadingFile(false);
    setOptions({});
    onDirty();
    setImportedCount(null);
    setFileError(null);
    setWorkbook(null);
    setSource(text);
  };

  const openFile = async (file: File) => {
    const change = ++latestChange.current;
    setImportedCount(null);
    setFileError(null);
    setIsReadingFile(true);
    // A file that cannot be used leaves the text that is already there.
    const fail = (message: string) => {
      setIsReadingFile(false);
      setFileError(message);
    };
    if (file.size > MAX_WORD_SHEET_BYTES) {
      fail('File quá lớn: Excel tối đa 5 MB, CSV tối đa 1 MB.');
      return;
    }
    const buffer = await file.arrayBuffer().catch(() => null);
    if (change !== latestChange.current) return;
    if (!buffer) {
      fail('Không đọc được file này.');
      return;
    }
    const bytes = new Uint8Array(buffer);
    // How .xlsx files start, and old .xls files or those with a password: text never does.
    if (/^(PK\x03\x04|\xD0\xCF\x11\xE0)/.test(String.fromCharCode(...bytes.slice(0, 4)))) {
      const reader = await import('@/lib/wordSheet').catch(() => null);
      if (change !== latestChange.current) return;
      if (!reader) {
        fail('Không tải được phần đọc file Excel. Kiểm tra mạng rồi chọn lại file. Vẫn lỗi thì lưu từ vựng trước, rồi tải lại trang.');
        return;
      }
      try {
        const sheets = await reader.openWordSheets(bytes);
        if (change !== latestChange.current) return;
        changeSource('');
        setWorkbook({ name: file.name, sheets, sheet: sheets[0].name });
      } catch (error) {
        if (change === latestChange.current) fail(officeErrorMessage(error));
      }
      return;
    }
    if (bytes.length > MAX_CSV_BYTES) {
      fail('File quá lớn, tối đa 1 MB.');
      return;
    }
    const text = decodeCsv(bytes);
    if (text === null) fail(NOT_UTF8);
    else if (!text.trim()) fail('File này không có dữ liệu.');
    else changeSource(text);
  };

  return (
    <section
      aria-label="Nhập nhanh"
      className="rounded-xl border border-line p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Nhập nhanh</h4>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {/* encodeURIComponent keeps the BOM. */}
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`}
            download="tu-vung-mau.csv"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent-text hover:underline"
          >
            <Download className="w-3.5 h-3.5" /> Tải file CSV mẫu
          </a>
          <a
            href="/tu-vung-mau.xlsx"
            download
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent-text hover:underline"
          >
            <Download className="w-3.5 h-3.5" /> Tải file Excel mẫu
          </a>
        </div>
      </div>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Chọn file CSV (UTF-8, tối đa 1 MB) hoặc Excel (.xlsx, tối đa 5 MB)</span>
        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv,.xlsx"
          className="block w-full text-sm font-normal"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // So that choosing the same file again, once corrected, still counts as a change.
            e.target.value = '';
            if (file) void openFile(file);
          }}
        />
      </label>
      {workbook ? (
        <p className="break-words text-sm">File: {workbook.name}</p>
      ) : (
        <label className="block space-y-1 text-xs font-semibold">
          <span>Hoặc dán từ Excel / Google Sheets</span>
          <Textarea
            {...languageTextProps(language)}
            rows={4}
            className="min-h-0 font-normal"
            placeholder={`Thứ tự cột: ${names ? `từ (${names.text})` : 'từ'}, phiên âm, nghĩa, ví dụ, ${names?.textAlt ?? 'dạng chữ thứ hai'}`}
            value={source}
            onChange={(e) => {
              if (e.target.value.length > MAX_CSV_BYTES) setFileError('Nội dung dán quá lớn, tối đa 1 MB.');
              else changeSource(e.target.value);
            }}
          />
        </label>
      )}

      {isReadingFile && (
        <p role="status" className="text-sm text-ink-muted">
          Đang đọc file...
        </p>
      )}
      {fileError && (
        <StatusText tone="danger" role="alert">
          {fileError}
        </StatusText>
      )}
      {importedCount !== null && (
        <StatusText tone="success" role="status">
          Đã đưa {importedCount} từ vào bảng. Bấm "Lưu từ vựng" để ghi lại.
        </StatusText>
      )}

      {hasContent && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            {workbook ? (
              workbook.sheets.length > 1 && (
                <label className="flex flex-wrap items-center gap-2">
                  <span>Trang tính</span>
                  <Select
                    className="w-52"
                    disabled={isReadingFile}
                    value={workbook.sheet}
                    onChange={(e) => {
                      setOptions({});
                      setWorkbook({ ...workbook, sheet: e.target.value });
                    }}
                  >
                    {workbook.sheets.map(({ name }) => (
                      <option key={name}>{name}</option>
                    ))}
                  </Select>
                </label>
              )
            ) : (
              <label className="flex flex-wrap items-center gap-2">
                <span>Dấu phân cách</span>
                <Select
                  className="w-52"
                  value={options.delimiter ?? ''}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, delimiter: (e.target.value || undefined) as Delimiter | undefined }))
                  }
                >
                  <option value="">
                    Tự nhận
                    {!options.delimiter && ` (${DELIMITERS.find((d) => d.value === parsed.delimiter)?.label})`}
                  </option>
                  {DELIMITERS.map(({ value, label }) => (
                    <option key={label} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={parsed.hasHeader}
                onChange={(e) => setOptions((prev) => ({ ...prev, hasHeader: e.target.checked }))}
              />
              Dòng đầu là tiêu đề
            </label>
          </div>
          <p role="status" className="text-sm font-medium">
            {words.length} dòng hợp lệ · {parsed.errors.length} dòng lỗi · {repeatedLines.length} dòng trùng bị bỏ qua
          </p>
          {parsed.errors.length > 0 && (
            <StatusText tone="danger">
              {parsed.errors.slice(0, MAX_LISTED_ERRORS).map(({ line, message }) => (
                <p key={line}>
                  Dòng {line}: {message}
                </p>
              ))}
              {parsed.errors.length > MAX_LISTED_ERRORS && <p>Và {parsed.errors.length - MAX_LISTED_ERRORS} dòng khác.</p>}
            </StatusText>
          )}
          {repeatedLines.length > 0 && (
            <StatusText tone="warning">
              Dòng trùng: {repeatedLines.join(', ')}.
            </StatusText>
          )}

          {words.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="pb-1 text-left text-ink-muted">
                  {words.length > PREVIEW_ROWS ? `${PREVIEW_ROWS} từ đầu tiên` : 'Các từ sẽ nhập'}
                </caption>
                <thead>
                  <tr>
                    {[
                      names ? `Từ (${names.text})` : 'Từ',
                      'Phiên âm',
                      'Nghĩa',
                      'Ví dụ',
                      names?.textAlt ?? 'Dạng thứ hai',
                    ].map((name) => (
                      <th key={name} scope="col" className="py-1 pr-3 font-semibold">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {words.slice(0, PREVIEW_ROWS).map((word, index) => (
                    <tr key={index} className="border-t border-line">
                      {[word.text, word.reading, word.meaningVi, word.example].map((value, column) => (
                        <td key={column} {...languageTextProps(language)} className="py-1 pr-3">
                          {value}
                        </td>
                      ))}
                      <td {...languageTextProps(language && textAltLanguage(language))} className="py-1 pr-3">
                        {word.textAlt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <fieldset className="flex flex-wrap gap-4 text-sm">
            <legend className="sr-only">Cách nhập</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="import-mode" checked={!replace} onChange={() => setReplace(false)} />
              Thêm vào cuối
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="import-mode" checked={replace} onChange={() => setReplace(true)} />
              Thay toàn bộ
            </label>
          </fieldset>
          {total > MAX_WORDS && (
            <StatusText tone="danger">
              <p>
                Mỗi bài tối đa {MAX_WORDS} từ, nhập xong sẽ có {total} từ. Hãy bớt dòng hoặc chọn "Thay toàn bộ".
              </p>
            </StatusText>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={words.length === 0 || total > MAX_WORDS}
              onClick={() => {
                onImport(words, replace);
                changeSource('');
                setImportedCount(words.length);
              }}
            >
              Nhập {words.length} từ vào bảng
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => changeSource('')}>
              Xóa nội dung
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
