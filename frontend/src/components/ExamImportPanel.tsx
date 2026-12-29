// LỊCH SỬ THAY ĐỔI
// 2026-12-29: danh sách câu cần xem lại còn hiện khi mở lại bản nháp (addedCount null)
// 2026-12-29: hai ghi chú giống nhau không trùng key
// 2026-12-29: tạo file

import { Fragment, useEffect, useRef, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import { MarkedText } from '@/components/MarkedText';
import { StatusText } from '@/components/StatusText';
import { Button, Select } from '@/components/ui/primitives';
import type { ExamFile } from '@/lib/examFile';
import { MAX_EXAM_FILE_BYTES, NO_ANSWER } from '@/lib/importedExam';
import type { ImportedExam, ImportedQuestion } from '@/lib/importedExam';
import { languageTextProps, officeErrorMessage } from '@/lib/utils';
import type { Language } from '@/types/api';

/** The same reason for many questions is one entry. */
function groupByReason<T extends { reason: string }>(items: T[]): { reason: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.reason, [...(groups.get(item.reason) ?? []), item]);
  return [...groups].map(([reason, members]) => ({ reason, items: members }));
}

function reasonText(reason: string, count: number): string {
  if (reason === NO_ANSWER) return `${count} câu chưa có đáp án:`;
  return count > 1 ? `${count} câu: ${reason}` : reason;
}

const letterOf = (index: number) => String.fromCharCode(65 + index);

function QuestionPreview({ question }: { question: ImportedQuestion }) {
  const { prompt, options, answers, answerSource, explanation } = question;
  const answer = options.length > 0 ? answers.map((a) => `${letterOf(options.indexOf(a))}. ${a}`) : answers;
  return (
    <>
      <p className="whitespace-pre-line break-words">
        <MarkedText text={prompt} />
      </p>
      {options.map((option, index) => (
        <p key={index} className="break-words pl-4">
          {letterOf(index)}. <MarkedText text={option} />
        </p>
      ))}
      {answers.length > 0 ? (
        <p className="break-words font-medium">
          Đáp án: <MarkedText text={answer.join('; ')} />
          {answerSource && <span className="font-normal text-ink-muted"> (theo {answerSource})</span>}
        </p>
      ) : (
        <StatusText tone="warning">{NO_ANSWER}</StatusText>
      )}
      {explanation && (
        <p className="whitespace-pre-line break-words text-ink-soft">
          Giải thích: <MarkedText text={explanation} />
        </p>
      )}
    </>
  );
}

function ExamPreview({ exam, language }: { exam: ImportedExam; language: Language | undefined }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">Xem trước {exam.questions.length} câu</summary>
      <ol className="mt-2 space-y-4" {...languageTextProps(language)}>
        {exam.questions.map((question, index) => {
          const { passage } = question;
          const isFirst = passage !== null && exam.questions[index - 1]?.passage !== passage;
          const { title, lead, content, source } = exam.passages[passage ?? -1] ?? {};
          return (
            <Fragment key={index}>
              {isFirst && (
                <li className="space-y-1 rounded-lg bg-raised p-3">
                  <p className="font-semibold">
                    Bài đọc {passage + 1}
                    {title && `: ${title}`}
                  </p>
                  {lead && <p className="whitespace-pre-line break-words text-ink-muted">Câu dẫn, không đưa vào: {lead}</p>}
                  <p className="whitespace-pre-line break-words">
                    <MarkedText text={content ?? ''} />
                  </p>
                  {source && <p className="text-ink-muted">Nguồn: {source}</p>}
                </li>
              )}
              <li className="space-y-1">
                <p className="font-semibold">
                  {question.place}
                  {passage !== null && ` · Bài đọc ${passage + 1}`}
                </p>
                <QuestionPreview question={question} />
              </li>
            </Fragment>
          );
        })}
      </ol>
    </details>
  );
}

interface OpenedFile {
  name: string;
  file: ExamFile;
  sheet: string | undefined;
  /** Null when this sheet cannot be read. */
  exam: ImportedExam | null;
}

/** Reads an exam from a Word or Excel file, shows what was understood, and hands it over as drafts. */
export function ExamImportPanel({
  language,
  questionRoom,
  passageRoom,
  knowsPassages,
  onPendingChange,
  onImport,
}: {
  language: Language | undefined;
  /** How many questions and passages still fit in the quiz. */
  questionRoom: number;
  passageRoom: number;
  /** False for an older API, which would lose the passages. */
  knowsPassages: boolean;
  /** Must be stable. True while a file is being read, or was read but not put into the quiz. */
  onPendingChange: (isPending: boolean) => void;
  onImport: (exam: ImportedExam) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [readingName, setReadingName] = useState<string | null>(null);
  const [opened, setOpened] = useState<OpenedFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** A file that is read slowly must not replace one chosen later. */
  const latestChange = useRef(0);

  const isPending = readingName !== null || opened !== null;
  useEffect(() => onPendingChange(isPending), [isPending, onPendingChange]);

  const clear = () => {
    latestChange.current++;
    setReadingName(null);
    setOpened(null);
    setError(null);
  };

  const readSheet = (name: string, file: ExamFile, sheet: string | undefined) => {
    setError(null);
    try {
      setOpened({ name, file, sheet, exam: file.read(sheet) });
    } catch (failure) {
      // Another sheet can still be chosen.
      if (file.sheets.length > 1) setOpened({ name, file, sheet, exam: null });
      setError(`${sheet ? `Trang "${sheet}"` : name}: ${officeErrorMessage(failure)}`);
    }
  };

  const openFile = async (chosen: File) => {
    const change = ++latestChange.current;
    setError(null);
    setReadingName(chosen.name);
    // A file that cannot be used leaves the one that was read before.
    const fail = (message: string) => {
      setReadingName(null);
      setError(`${chosen.name}: ${message}`);
    };
    if (chosen.size > MAX_EXAM_FILE_BYTES) return fail('File quá lớn, tối đa 10 MB.');

    const reader = await import('@/lib/examFile').catch(() => null);
    if (change !== latestChange.current) return;
    if (!reader) {
      return fail('Không tải được phần đọc file. Kiểm tra mạng rồi chọn lại file. Vẫn lỗi thì lưu quiz trước, rồi tải lại trang.');
    }
    try {
      const file = await reader.openExamFile(new Uint8Array(await chosen.arrayBuffer()));
      if (change !== latestChange.current) return;
      setReadingName(null);
      readSheet(chosen.name, file, file.sheets[0]);
    } catch (failure) {
      if (change === latestChange.current) fail(officeErrorMessage(failure));
    }
  };

  if (!isOpen) {
    return (
      <Button type="button" variant="outline" onClick={() => setIsOpen(true)}>
        <FileUp className="w-4 h-4" /> Nhập từ Word, Excel
      </Button>
    );
  }

  const exam = opened?.exam;
  const toReview = exam?.questions.flatMap(({ place, issues }) => issues.map((reason) => ({ place, reason }))) ?? [];
  const withoutAnswer = toReview.filter(({ reason }) => reason === NO_ANSWER).length;
  const count = exam?.questions.length ?? 0;
  const obstacles = exam
    ? [
        exam.problem,
        count === 0 && 'Không có câu nào đưa vào được.',
        !exam.problem &&
          count > questionRoom &&
          `Quiz còn chỗ cho ${questionRoom} câu, thiếu chỗ cho ${count - questionRoom} câu. Hãy xóa bớt câu trong quiz hoặc trong file.`,
        !knowsPassages &&
          exam.passages.length > 0 &&
          'File có bài đọc, nhưng máy chủ còn chạy bản cũ nên chưa lưu được bài đọc. Hãy thử lại sau ít phút.',
        knowsPassages &&
          exam.passages.length > passageRoom &&
          `Quiz còn chỗ cho ${passageRoom} bài đọc, thiếu chỗ cho ${exam.passages.length - passageRoom} bài đọc.`,
      ].filter((text): text is string => Boolean(text))
    : [];

  return (
    <section aria-label="Nhập từ Word, Excel" className="rounded-xl border border-line p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Nhập từ Word, Excel</h4>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {[
            ['Word', '/de-mau.docx'],
            ['Excel', '/de-mau.xlsx'],
          ].map(([kind, href]) => (
            <a
              key={href}
              href={href}
              download
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent-text hover:underline"
            >
              <Download className="w-3.5 h-3.5" /> Tải file {kind} mẫu
            </a>
          ))}
        </div>
      </div>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Chọn file đề (.docx, .xlsx, tối đa 10 MB)</span>
        <input
          type="file"
          accept=".docx,.xlsx"
          className="block w-full text-sm font-normal"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // So that choosing the same file again, once corrected, still counts as a change.
            e.target.value = '';
            if (file) void openFile(file);
          }}
        />
      </label>

      {error && (
        <StatusText tone="danger" role="alert">
          {error}
        </StatusText>
      )}
      {readingName && (
        <p role="status" className="break-words text-sm text-ink-muted">
          Đang đọc {readingName}...
        </p>
      )}
      {opened && <p className="break-words text-sm">File: {opened.name}</p>}
      {opened && opened.file.sheets.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span>Trang tính</span>
          <Select
            className="w-52"
            value={opened.sheet}
            onChange={(e) => readSheet(opened.name, opened.file, e.target.value)}
          >
            {opened.file.sheets.map((sheet) => (
              <option key={sheet}>{sheet}</option>
            ))}
          </Select>
        </label>
      )}

      {exam && (
        <div className="space-y-3">
          <p role="status" className="text-sm font-medium">
            Đọc được {count} câu · {exam.passages.length} bài đọc ·{' '}
            {exam.questions.filter(({ issues }) => issues.length > 0).length} câu cần xem lại
          </p>
          {exam.notes.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
              {exam.notes.map((note, index) => (
                <li key={index} className="break-words">
                  {note}
                </li>
              ))}
            </ul>
          )}
          {toReview.length > 0 && (
            <StatusText tone="warning">
              <p className="font-medium">Cần xem lại (số câu trong file):</p>
              <ul className="space-y-1">
                {groupByReason(toReview).map(({ reason, items }) => (
                  <li key={reason}>
                    {reasonText(reason, items.length)} {items.map(({ place }) => place).join(', ')}
                  </li>
                ))}
              </ul>
            </StatusText>
          )}
          {exam.unreadable.length > 0 && (
            <div className="space-y-2">
              <StatusText tone="danger">
                {exam.unreadable.length} câu không đọc được nên không đưa vào. Hãy chép tay từ chữ gốc:
              </StatusText>
              <ul className="space-y-2 text-sm">
                {exam.unreadable.map(({ place, text, reason }, index) => (
                  <li key={index} className="space-y-1 rounded-lg bg-raised p-3">
                    <p className="font-semibold">
                      {place}: {reason}
                    </p>
                    <p className="whitespace-pre-line break-words">{text}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {exam.unused.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Phần không dùng ({exam.unused.length})</summary>
              <ul className="mt-2 space-y-1">
                {exam.unused.map(({ place, text }, index) => (
                  <li key={index} className="whitespace-pre-line break-words">
                    <span className="text-ink-muted">{place}:</span> {text}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {count > 0 && <ExamPreview exam={exam} language={language} />}
          {obstacles.map((text) => (
            <StatusText key={text} tone="danger">
              {text}
            </StatusText>
          ))}
        </div>
      )}

      {isPending && (
        <div className="flex flex-wrap gap-2">
          {exam && (
            <Button
              type="button"
              size="sm"
              // Two lines on a phone.
              className="h-auto min-h-8 py-1.5"
              disabled={obstacles.length > 0 || readingName !== null}
              onClick={() => {
                clear();
                onImport(exam);
              }}
            >
              Đưa {count} câu vào bản nháp
              {withoutAnswer > 0 && ` (${withoutAnswer} câu chưa có đáp án)`}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={clear}>
            Bỏ file này
          </Button>
        </div>
      )}
    </section>
  );
}

export interface ReviewItem {
  /** `key` of the question draft. */
  key: number;
  /** Position in the quiz now, from 1. */
  number: number;
  reason: string;
}

/** What is left to check after an import. Takes the focus when it appears right after one. */
export function ExamReview({
  addedCount,
  items,
  onOpen,
  onDismiss,
}: {
  /** Null for a draft from before, taken up again. */
  addedCount: number | null;
  items: ReviewItem[];
  onOpen: (key: number) => void;
  onDismiss: (reason: string) => void;
}) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (addedCount !== null) section.current?.focus();
  }, []);

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label="Câu cần xem lại"
      className="rounded-xl border border-line p-4 space-y-3 text-sm"
    >
      {addedCount !== null && (
        <StatusText tone="success">
          Đã thêm {addedCount} câu vào cuối bản nháp. Bấm "Lưu quiz" để ghi lại.
        </StatusText>
      )}
      {items.length === 0 ? (
        <p>Không còn câu nào cần xem lại.</p>
      ) : (
        <>
          <h4 className="font-semibold">Câu cần xem lại (số câu trong quiz)</h4>
          <ul className="space-y-3">
            {groupByReason(items).map(({ reason, items: members }) => (
              <li key={reason} className="space-y-1">
                <p className="break-words">{reasonText(reason, members.length)}</p>
                <div className="flex flex-wrap gap-2">
                  {members.map(({ key, number }) => (
                    <Button key={key} type="button" variant="outline" size="sm" onClick={() => onOpen(key)}>
                      Câu {number}
                    </Button>
                  ))}
                  {reason !== NO_ANSWER && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Đã xem: ${reason}`}
                      onClick={() => {
                        onDismiss(reason);
                        // The button goes away with its entry.
                        section.current?.focus();
                      }}
                    >
                      Đã xem
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
