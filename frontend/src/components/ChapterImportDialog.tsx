// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nhận file zip có hình, tải hình lên trước rồi mới nhập các chương
// 2026-12-28: tạo file

import { useRef, useState } from 'react';
import { useMutation, type UseQueryResult } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { ConnectionError, apiClient, isEndpointUnavailableError, itemErrorMessages } from '@/api/client';
import { QueryStatus } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Modal } from '@/components/ui/primitives';
import { CHAPTER_ITEM_LABELS, countContent, describeLesson, MAX_CHAPTER_FILE_BYTES } from '@/lib/chapterFile';
import { MAX_CHAPTER_ZIP_BYTES, readChapterUpload, uploadChapterPictures } from '@/lib/chapterPictures';
import type { ChapterUpload, ReadyPictures } from '@/lib/chapterPictures';
import type { CourseDetail, ImportChaptersResult } from '@/types/api';

const MAX_LISTED_ERRORS = 50;
const MAX_LISTED_NAMES = 10;

const describeCounts = ({ chapters, lessons, words, questions }: ImportChaptersResult) =>
  `${chapters} chương, ${lessons} bài, ${words} từ, ${questions} câu hỏi`;

function ErrorList({ errors }: { errors: string[] }) {
  return (
    <StatusText tone="danger" role="alert">
      {errors.length > 1 && (
        <p className="font-semibold">
          Có {errors.length} lỗi{errors.length > MAX_LISTED_ERRORS && `, hiện ${MAX_LISTED_ERRORS} lỗi đầu`}:
        </p>
      )}
      <ul className="space-y-1">
        {errors.slice(0, MAX_LISTED_ERRORS).map((error, index) => (
          <li key={index}>{error}</li>
        ))}
      </ul>
    </StatusText>
  );
}

/** Adds the chapters of a file to a course, after showing what is in the file. Mount it to open it. */
export function ChapterImportDialog({
  course,
  courseQuery,
  isUnconfirmed,
  onClose,
  onError,
  onDone,
}: {
  course: CourseDetail;
  /** Where `course` comes from, to load it again. */
  courseQuery: UseQueryResult<unknown>;
  /** An import got no answer, and the course has not been loaded again since. */
  isUnconfirmed: boolean;
  onClose: () => void;
  onError: (error: unknown) => void;
  /** Called with a message after the chapters were added. */
  onDone: (message: string) => void;
}) {
  const [fileName, setFileName] = useState('');
  const [upload, setUpload] = useState<ChapterUpload | null>(null);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  /** Counts the files chosen, so that one read slowly does not replace a newer one. */
  const latestFile = useRef(0);
  const readyPictures = useRef<ReadyPictures>(new Map());
  const [progress, setProgress] = useState('');

  const importChapters = useMutation({
    mutationFn: async (chosen: ChapterUpload) => {
      const input = await uploadChapterPictures(chosen, readyPictures.current, setProgress);
      setProgress('Đang nhập...');
      try {
        return await apiClient.importChapters(course.id, input);
      } catch (error) {
        if (!isEndpointUnavailableError(error)) throw error;
        // Either the course is gone, and this fails in the same way, or the API is older than this page.
        await apiClient.getManageCourseDetail(course.id);
        throw new Error('Máy chủ đang cập nhật nên chưa nhập được. Vui lòng thử lại sau vài phút.');
      }
    },
    onMutate: () => setProgress(''),
    onSuccess: (created) => onDone(`Đã nhập ${describeCounts(created)} vào cuối khóa học.`),
    onError: (error) => onError(error),
  });

  const openFile = async (file: File) => {
    const number = ++latestFile.current;
    importChapters.reset();
    setFileName(file.name);
    setUpload(null);
    setFileErrors([]);
    readyPictures.current = new Map();
    const isZip = /\.zip$/i.test(file.name);
    if (file.size > (isZip ? MAX_CHAPTER_ZIP_BYTES : MAX_CHAPTER_FILE_BYTES)) {
      setFileErrors([`File quá lớn, tối đa ${isZip ? 20 : 5} MB.`]);
      return;
    }
    const bytes = await file.arrayBuffer().catch(() => null);
    if (number !== latestFile.current) return;
    if (!bytes) {
      setFileErrors(['Không đọc được file này.']);
      return;
    }
    const read = await readChapterUpload(new Uint8Array(bytes));
    if (number !== latestFile.current) return;
    if ('errors' in read) setFileErrors(read.errors);
    else setUpload(read);
  };

  return (
    <Modal open onClose={onClose} title={`Nhập từ file: ${course.title}`} isBusy={importChapters.isPending}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-sm text-ink-soft">Các chương trong file được thêm vào cuối khóa học. Chương đã có giữ nguyên.</p>
          <div className="flex flex-wrap gap-x-4">
            {[
              { href: '/chuong-mau.json', label: 'Tải file mẫu' },
              { href: '/chuong-mau.zip', label: 'Tải file mẫu có hình' },
            ].map(({ href, label }) => (
              <a
                key={href}
                href={href}
                download
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent-text hover:underline md:min-h-0"
              >
                <Download className="w-3.5 h-3.5" /> {label}
              </a>
            ))}
          </div>
        </div>
        <label className="block space-y-1 text-xs font-semibold">
          <span>Chọn file JSON (UTF-8, tối đa 5 MB), hoặc file ZIP có hình (tối đa 20 MB)</span>
          <input
            type="file"
            accept=".json,.zip,application/json,application/zip"
            className="block w-full text-sm font-normal"
            onChange={(e) => {
              const file = e.target.files?.[0];
              // So that choosing the same file again, once corrected, still counts as a change.
              e.target.value = '';
              if (file) void openFile(file);
            }}
          />
        </label>
        {/* The browser shows no name: the choice is cleared at once, see above. */}
        {fileName && <p className="break-words text-sm text-ink">File: {fileName}</p>}
        {fileErrors.length > 0 && <ErrorList errors={fileErrors} />}

        {upload && (
          <section aria-label="Nội dung file" className="space-y-2">
            <p role="status" className="text-sm font-semibold text-ink">
              File có {describeCounts(countContent(upload.input))}
              {upload.pictures.size > 0 && `, ${upload.pictures.size} hình`}.
            </p>
            {upload.unused.length > 0 && (
              <StatusText tone="warning">
                <p className="break-words">
                  {upload.unused.length} file trong zip không được nhắc tới nên sẽ bỏ qua: {upload.unused.slice(0, MAX_LISTED_NAMES).join(', ')}
                  {upload.unused.length > MAX_LISTED_NAMES && ', ...'}
                </p>
              </StatusText>
            )}
            {/* A tab stop, so that the arrow keys can scroll it. */}
            <div tabIndex={0} role="group" aria-label="Danh sách chương và bài" className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-line p-4">
              {upload.input.chapters.map((chapter, chapterIndex) => (
                <div key={chapterIndex} className="space-y-1">
                  {/* Numbered like in the error messages: by place in the file, whatever the title says. */}
                  <h4 className="break-words text-sm font-semibold text-ink">
                    <span className="text-ink-muted">[Chương {chapterIndex + 1}]</span> {chapter.title}
                  </h4>
                  <ul className="space-y-1">
                    {chapter.lessons.map((lesson, lessonIndex) => (
                      <li key={lessonIndex} className="break-words pl-3 text-sm text-ink-soft">
                        <span className="text-ink-muted">[Bài {lessonIndex + 1}]</span> {lesson.title}
                        <span className="block text-xs text-ink-muted">{describeLesson(lesson)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {course.status === 'Published' && (
          <StatusText tone="warning">
            Khóa này đang xuất bản: nhập xong là người học thấy ngay. Nên nhập vào khóa Nháp, xem lại rồi mới xuất bản.
          </StatusText>
        )}

        {importChapters.error && (
          <ErrorList errors={itemErrorMessages(importChapters.error, 'Không nhập được file. Vui lòng thử lại.', CHAPTER_ITEM_LABELS)} />
        )}
        {isUnconfirmed ? (
          courseQuery.error ? (
            <QueryStatus query={courseQuery} loading="" fallback="Không tải lại được danh sách chương." />
          ) : (
            <p role="status" className="text-sm text-ink-soft">Đang tải lại danh sách chương để kiểm tra...</p>
          )
        ) : (
          importChapters.error instanceof ConnectionError && (
            <p role="status" className="break-words text-sm text-ink-soft">
              {course.chapters.length > 0
                ? `Khóa học đang có: ${course.chapters.map((chapter) => chapter.title).join(', ')}. Nếu đã có chương trong file thì đóng cửa sổ này.`
                : 'Khóa học chưa có chương nào, bạn có thể nhập lại.'}
            </p>
          )
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Hủy</Button>
          <Button
            type="button"
            disabled={!upload || importChapters.isPending || isUnconfirmed}
            onClick={() => upload && importChapters.mutate(upload)}
          >
            {importChapters.isPending ? progress || 'Đang nhập...' : 'Nhập vào khóa học'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
