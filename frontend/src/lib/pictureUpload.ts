// LỊCH SỬ THAY ĐỔI
// 2026-12-30: kiểm tra mọi đường dẫn hình trước khi lưu; "Bỏ hình" không gỡ hết thì vẫn khóa Lưu và nói phải tự xóa
// 2026-12-30: tạo file, chèn hình vào ô đang soạn rồi mới tải lên ở nền; tìm hình chưa có trên web trước khi lưu

import { useEffect, useRef, useState } from 'react';
import { ApiError, apiClient, getUserErrorMessage } from '@/api/client';
import { splitFormulas } from '@/lib/formulas';
import { findPicturePaths, findPictures, pictureCode, setLocalPicture } from '@/lib/pictures';
import { PictureError, checkCanName, pathOf, shrinkPicture } from '@/lib/shrinkPicture';
import { typeInto } from '@/lib/typeInto';
import type { TextField } from '@/lib/typeInto';

export const NEW_PICTURE_ALT = 'Mô tả hình';
const MAX_FILES = 10;
/** Of the longest type. */
const CODE_LENGTH = pictureCode({ path: `/images/${'0'.repeat(32)}.webp`, alt: NEW_PICTURE_ALT }).length;

/** What this tab has uploaded itself, and when. */
const uploaded = new Map<string, number>();
const JUST_NOW_MS = 60 * 60 * 1000;

/**
 * Sends a picture to the store, also one that is known to be there: the store writes down the day, and what was not used
 * for long would be cleaned up otherwise.
 */
export async function uploadPicture(path: string, blob: Blob): Promise<void> {
  if (Date.now() - (uploaded.get(path) ?? 0) < JUST_NOW_MS) return;
  const answer = await apiClient.uploadPicture(blob);
  if (answer.path !== path) throw new Error('Kho hình trả lời không đúng. Vui lòng thử lại.');
  uploaded.set(path, Date.now());
}

/** Only a clear "not found" counts. Anything else, such as no connection, must not keep a text from being saved. */
async function isMissing(path: string): Promise<boolean> {
  try {
    return (await fetch(path, { signal: AbortSignal.timeout(10_000) })).status === 404;
  } catch {
    return false;
  }
}

/**
 * Before saving: fails like the API would when a picture is not on the web. Its upload was cut off when the page was
 * closed, and the draft still has it. `places` has the texts by where they are, in the way of the API ("questions[0].Prompt").
 * Pictures in `saved`, a text the server has, are not looked up. All others are, also those that only a lesson shows.
 */
export async function checkPictures(places: Record<string, string[]>, saved: string): Promise<void> {
  const found = Object.entries(places).flatMap(([place, texts]) =>
    texts.flatMap((text) => {
      const pictures = findPictures(text);
      return findPicturePaths(text).map((path) => ({ place, path, alt: pictures.find((picture) => picture.path === path)?.alt.trim() }));
    })
  );
  const unknown = [...new Set(found.map(({ path }) => path))].filter((path) => !uploaded.has(path) && !saved.includes(path));
  const answers = await Promise.all(unknown.map(isMissing));
  const missing = found.filter(({ path }) => answers[unknown.indexOf(path)]);
  if (missing.length === 0) return;
  const errors: Record<string, string[]> = {};
  for (const { place, path, alt } of missing) {
    (errors[place] ??= []).push(
      `Hình "${alt || path}" chưa được tải lên vì trang bị đóng giữa chừng. Hãy chèn lại hình này, hoặc xóa nó khỏi chữ.`
    );
  }
  throw new ApiError(400, Object.values(errors)[0][0], undefined, errors);
}

/** What an author should know about the pictures of a text. It can be saved all the same. */
export const findPictureProblem = (text: string): string | null =>
  findPictures(text).some(({ alt }) => !alt.trim() || alt.trim() === NEW_PICTURE_ALT)
    ? `Hình chưa có mô tả. Hãy thay "${NEW_PICTURE_ALT}" bằng vài chữ nói hình vẽ gì, cho người không xem được hình.`
    : null;

/** The files that were dropped or pasted, or null when it is something else, such as text. */
export function filesOf(data: DataTransfer | null): File[] | null {
  if (!data?.types.includes('Files')) return null;
  return [...data.files];
}

interface Upload {
  path: string;
  blob: Blob;
  /** Null while it is on its way. */
  error: string | null;
  /** The author gave it up. While it is still shown, its code could not be taken out. */
  isDropped?: true;
}

/** Where pictures go in: not into the middle of a formula or of another picture. */
function insertionPoint(value: string, position: number): number {
  const around = splitFormulas(value).find((piece) => piece.text === null && piece.start < position && position < piece.end);
  return around?.end ?? position;
}

/**
 * The pictures being put into the texts of one editor. The name of a picture comes from its content, so the text gets its
 * final code right away and is never changed again by the upload: typing on or opening another question cannot mix
 * anything up.
 *
 * `text`: everything that is being written, to know which pictures are still in it.
 * `onDrop`: takes a picture that could not be uploaded out of the text again.
 */
export function usePictureUploads(text: string, onDrop: (path: string) => void) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  /** Before they are drawn, a second insert must see the uploads of the first. */
  const running = useRef(new Set<string>());

  // A file that misses its field must not replace the page that is being written.
  useEffect(() => {
    const stop = (event: DragEvent) => {
      const isForInput = event.target instanceof HTMLInputElement && event.target.type === 'file';
      if (event.defaultPrevented || isForInput || !event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, []);

  const start = async (path: string, blob: Blob) => {
    setUploads((prev) => [...prev.filter((upload) => upload.path !== path), { path, blob, error: null }]);
    if (running.current.has(path)) return;
    running.current.add(path);
    try {
      await uploadPicture(path, blob);
      setUploads((prev) => prev.filter((upload) => upload.path !== path));
    } catch (error) {
      const message = getUserErrorMessage(error, 'Không tải được hình lên.');
      setUploads((prev) => prev.map((upload) => (upload.path === path ? { ...upload, error: message } : upload)));
    } finally {
      running.current.delete(path);
    }
  };

  /** Puts pictures at the cursor of a field, or at its end when `isUnused`. */
  const insert = async (field: TextField, files: File[], isUnused = false) => {
    setProblems([]);
    const separator = field instanceof HTMLTextAreaElement ? '\n' : ' ';
    const refuse = (...messages: string[]) => setProblems(messages);
    if (files.length === 0) return refuse('Không có file hình nào.');
    if (files.length > MAX_FILES) return refuse(`Mỗi lần chèn tối đa ${MAX_FILES} hình.`);
    const hasRoom = (length: number) => field.maxLength < 0 || field.value.length + length <= field.maxLength;
    if (!hasRoom(files.length * (CODE_LENGTH + 1) - 1)) {
      return refuse(`Ô này chỉ nhận tối đa ${field.maxLength} ký tự, không còn chỗ cho hình (mỗi hình cần khoảng ${CODE_LENGTH} ký tự).`);
    }

    const before = field.value;
    const cursor = isUnused ? before.length : (field.selectionEnd ?? before.length);
    const pictures: { path: string; blob: Blob }[] = [];
    const failures: string[] = [];
    setPreparing((count) => count + 1);
    try {
      checkCanName();
      for (const file of files) {
        try {
          const blob = await shrinkPicture(file);
          pictures.push({ blob, path: await pathOf(blob) });
        } catch (error) {
          if (!(error instanceof PictureError)) throw error;
          failures.push(error.message);
        }
      }
    } catch (error) {
      return refuse(error instanceof PictureError ? error.message : 'Không chèn được hình. Vui lòng thử lại.');
    } finally {
      setPreparing((count) => count - 1);
    }
    if (pictures.length === 0) return refuse(...failures);

    const focused = document.activeElement;
    const isTyping = focused === field;
    const isUntouched = field.value === before;
    // Closed, or changed by something else than typing in it, such as an option above it that was deleted.
    if (!field.isConnected || field.matches(':disabled') || (!isUntouched && !isTyping)) {
      return refuse(...failures, 'Ô đang soạn đã thay đổi trong lúc chuẩn bị hình nên hình chưa được chèn. Hãy bấm vào ô rồi chọn lại hình.');
    }
    const code = pictures.map(({ path }) => pictureCode({ path, alt: NEW_PICTURE_ALT })).join(separator);
    if (!hasRoom(code.length)) return refuse(...failures, `Ô này chỉ nhận tối đa ${field.maxLength} ký tự, không còn chỗ cho hình.`);

    for (const { path, blob } of pictures) setLocalPicture(path, blob);
    const at = insertionPoint(field.value, isUntouched ? cursor : (field.selectionEnd ?? field.value.length));
    typeInto(field, at, at, code);
    const isElsewhere = !isTyping && focused instanceof HTMLElement && focused.matches('input, textarea, select');
    if (isElsewhere) focused.focus();
    // To type over it. Not while the user is typing something else, which would then replace it.
    else if (isUntouched) field.setSelectionRange(at + 2, at + 2 + NEW_PICTURE_ALT.length);
    setProblems(failures);
    for (const { path, blob } of pictures) void start(path, blob);
  };

  // Taken out of the text again, a picture is of no interest any more. Ctrl+Z can bring it back.
  const shown = uploads.filter(({ path }) => text.includes(path));
  return {
    insert,
    uploads: shown,
    isUploading: preparing > 0 || shown.some(({ error }) => error === null),
    /** Saving has to wait: the text would show a picture that is not there. */
    isBlocking: preparing > 0 || shown.length > 0,
    problems,
    dismissProblems: () => setProblems([]),
    retry: ({ path, blob }: Upload) => void start(path, blob),
    drop: ({ path }: Upload) => {
      // Kept in the list: it only disappears, and stops blocking, when the text really does not have it any more.
      setUploads((prev) => prev.map((upload) => (upload.path === path ? { ...upload, isDropped: true } : upload)));
      onDrop(path);
    },
  };
}

export type PictureUploads = ReturnType<typeof usePictureUploads>;
