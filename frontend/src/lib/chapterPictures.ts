// LỊCH SỬ THAY ĐỔI
// 2026-12-30: mô tả hình nhận cặp [ ]; nhận hình ở tiêu đề bài đọc; báo hai file trùng tên; file .json lẻ quá 5 MB dù mang tên .zip
// 2026-12-30: tạo file, đọc file chương lẻ hoặc file zip có hình, kiểm tra rồi tải hình lên trước khi nhập

import { ApiError, getUserErrorMessage, withItemPlace } from '@/api/client';
import { CHAPTER_ITEM_LABELS, MAX_CHAPTER_FILE_BYTES, readChapterFile } from '@/lib/chapterFile';
import { pictureNameOf, pictureTypeOf } from '@/lib/pictureFile';
import { uploadPicture } from '@/lib/pictureUpload';
import { ALT_PATTERN } from '@/lib/pictures';
import { checkCanName, pathOf, PictureError, shrinkPicture } from '@/lib/shrinkPicture';
import type { ZipFile } from '@/lib/zipFile';
import type { ImportChaptersInput } from '@/types/api';

export const MAX_CHAPTER_ZIP_BYTES = 20 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;
const MAX_PICTURES = 200;
const UPLOADS_AT_ONCE = 3;

const FOLDER = 'hinh/';
/** Any picture. A file name may have brackets in it, which Windows adds to a second copy: "hinh (1).png". */
const PICTURE = new RegExp(String.raw`!\[(${ALT_PATTERN})\]\(([^()\n]*(?:\([^()\n]*\)[^()\n]*)*)\)`, 'g');
/** Meant to be in the folder, however it is written. */
const IN_FOLDER = /^[\s<./\\]*hinh[/\\]/i;
const LEFT_OVER = /\]\([\s<./\\]*hinh[/\\]/i;

interface ZipPicture {
  bytes: Uint8Array;
  /** Where it is mentioned first, in the way of the API. */
  place: string;
}

export interface ChapterUpload {
  input: ImportChaptersInput;
  /** Those that the chapters mention, by what they are called there: "hinh/tam-giac.png". */
  pictures: Map<string, ZipPicture>;
  /** What is in the zip for nothing. */
  unused: string[];
}

/** Changes every text of a file. `visit` is told where it is, and the type of the question it belongs to. */
function mapTexts(value: unknown, visit: (text: string, path: string, type: unknown) => string, path = '', type?: unknown): unknown {
  if (typeof value === 'string') return visit(value, path, type);
  if (Array.isArray(value)) return value.map((item, index) => mapTexts(item, visit, `${path}[${index}]`, type));
  if (typeof value !== 'object' || value === null) return value;
  const fields = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(fields).map(([name, field]) => [name, mapTexts(field, visit, path ? `${path}.${name}` : name, fields.type)])
  );
}

const QUIZ_FIELDS = ['questions.prompt', 'questions.options', 'questions.explanation', 'passages.title', 'passages.content'];

/** Where the web shows pictures. The answer of a choice is one of its options, so it changes along with them. */
function placeOf(path: string, type: unknown): 'lesson' | 'quiz' | 'none' {
  const field = path.replace(/\[\d+\]/g, '').replace('chapters.lessons.', '');
  if (field === 'contentMarkdown') return 'lesson';
  const isAnswer = field === 'quiz.questions.answers' && type === 'SingleChoice';
  return isAnswer || QUIZ_FIELDS.some((name) => field === `quiz.${name}`) ? 'quiz' : 'none';
}

/** The names of the pictures that are mentioned, each with its first place. `report` gets what is written wrong. */
function findMentions(input: ImportChaptersInput, report: (path: string, message: string) => void) {
  const mentions: { name: string; place: string }[] = [];
  mapTexts(input, (text, path, type) => {
    const place = placeOf(path, type);
    if (place === 'none') {
      if (LEFT_OVER.test(text)) report(path, 'Chỗ này không nhận hình. Hình chỉ dùng được trong nội dung bài, câu hỏi, lựa chọn, giải thích, tiêu đề và nội dung bài đọc.');
      return text;
    }
    const rest = text.replace(PICTURE, (_, alt: string, target: string) => {
      if (target.startsWith(FOLDER)) mentions.push({ name: target.normalize(), place: path });
      else if (IN_FOLDER.test(target)) report(path, `Đường dẫn hình phải viết là hinh/ten-hinh.png, không phải "${target}".`);
      else if (place === 'quiz' && !pictureNameOf(target)) report(path, `Quiz chỉ nhận hình trong thư mục hinh của file zip, không nhận "${target}".`);
      // A picture in there would be lost.
      return ` ${alt} `;
    });
    if (LEFT_OVER.test(rest)) report(path, 'Có hình viết chưa đúng. Hãy viết ![mô tả](hinh/ten-hinh.png). Mô tả nằm trên một dòng, dấu [ ] trong đó phải đủ cặp và không lồng nhau.');
    return text;
  });
  return mentions;
}

/** Archive Utility on a Mac writes UTF-8 without saying so, and what is read then has two or three letters for one. */
function readableName(name: string): string {
  let text = name;
  if (/^[\0-\xff]*$/.test(name)) {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(name, (letter) => letter.charCodeAt(0)));
    } catch {
      // Really in those letters.
    }
  }
  // Some programs on Windows write \, and a Mac takes accents apart.
  return text.replace(/\\/g, '/').normalize();
}

/** Written by the system, not by the author. */
const isJunk = (name: string) => name.endsWith('/') || /(^|\/)(__MACOSX\/|\.|Thumbs\.db$|desktop\.ini$)/i.test(name);

function findJson(names: string[]): string {
  const atRoot = names.filter((name) => /^[^/]+\.json$/i.test(name));
  if (atRoot.length === 1) return atRoot[0];
  if (atRoot.length > 1) {
    throw new Error(`File zip có ${atRoot.length} file .json (${atRoot.join(', ')}). Hãy chỉ để lại một file.`);
  }
  const nested = names.find((name) => /\.json$/i.test(name));
  throw new Error(
    nested
      ? `File .json đang nằm trong thư mục con ("${nested}"). Hãy mở thư mục đó, chọn file .json cùng thư mục hinh rồi nén lại.`
      : 'File zip chưa có file .json nào. Hãy nén file .json cùng thư mục hinh.'
  );
}

/** Reads a file of chapters, alone or in a zip with its pictures. Nothing is sent. */
export async function readChapterUpload(bytes: Uint8Array): Promise<ChapterUpload | { errors: string[] }> {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    // By what it is: a file that is only called .zip may be larger than this.
    if (bytes.length > MAX_CHAPTER_FILE_BYTES) return { errors: ['File quá lớn, tối đa 5 MB.'] };
    const file = readChapterFile(bytes);
    if (file.errors) return { errors: file.errors };
    const errors: string[] = [];
    const report = (path: string, message: string) => errors.push(withItemPlace(path, message, CHAPTER_ITEM_LABELS));
    const [first] = findMentions(file.input, report);
    if (first) report(first.place, `Có hình "${first.name}" nhưng đây là file .json lẻ. Hãy nén file này cùng thư mục hinh thành file .zip, rồi chọn file zip.`);
    return errors.length > 0 ? { errors } : { input: file.input, pictures: new Map(), unused: [] };
  }

  const reader = await import('@/lib/zipFile').catch(() => null);
  if (!reader) return { errors: ['Không tải được phần đọc file zip. Kiểm tra mạng rồi chọn lại file. Vẫn lỗi thì tải lại trang.'] };
  try {
    return readZip(reader.openZip(bytes));
  } catch (error) {
    if (!(error instanceof reader.ZipError)) return { errors: [(error as Error).message] };
    return {
      errors: [
        error.reason === 'tooLarge'
          ? 'Nội dung file zip quá lớn: file .json tối đa 5 MB, tất cả hình tối đa 50 MB.'
          : 'File zip này bị hỏng hoặc có mật khẩu nên không đọc được. Hãy nén lại rồi thử lại.',
      ],
    };
  }
}

function readZip(zip: ZipFile): ChapterUpload | { errors: string[] } {
  /** By the readable name, what the zip calls it. */
  const files = new Map<string, string>();
  for (const original of zip.sizes.keys()) {
    const name = readableName(original);
    if (isJunk(name)) continue;
    if (files.has(name)) throw new Error(`File zip có hai file cùng tên "${name}". Hãy chỉ để lại một file rồi nén lại.`);
    files.set(name, original);
  }
  const names = [...files.keys()];
  const json = findJson(names);
  const count = names.filter((name) => name.startsWith(FOLDER)).length;
  if (count > MAX_PICTURES) throw new Error(`Mỗi file zip tối đa ${MAX_PICTURES} hình, file này có ${count} hình.`);

  const file = readChapterFile(zip.unpack([files.get(json)!], MAX_CHAPTER_FILE_BYTES)[files.get(json)!]);
  if (file.errors) return { errors: file.errors };

  const errors: string[] = [];
  const report = (path: string, message: string) => errors.push(withItemPlace(path, message, CHAPTER_ITEM_LABELS));
  const places = new Map<string, string>();
  for (const { name, place } of findMentions(file.input, report)) {
    if (!files.has(name)) {
      const similar = names.find((other) => other.toLowerCase() === name.toLowerCase());
      report(
        place,
        similar
          ? `Không có hình "${name}", chỉ có "${similar}". Chữ hoa, chữ thường phải giống hệt nhau.`
          : `Không có hình "${name}" trong file zip.`
      );
    } else if (!places.has(name)) places.set(name, place);
  }

  const unpacked = zip.unpack([...places.keys()].map((name) => files.get(name)!), MAX_UNPACKED_BYTES);
  const pictures = new Map<string, ZipPicture>();
  for (const [name, place] of places) {
    const bytes = unpacked[files.get(name)!];
    if (pictureTypeOf(bytes)) pictures.set(name, { bytes, place });
    else report(place, `"${name}" không phải hình PNG, JPEG hay WebP.`);
  }
  if (errors.length > 0) return { errors };
  return { input: file.input, pictures, unused: names.filter((name) => name !== json && !places.has(name)) };
}

/** A picture that is ready to be uploaded, by its name in the zip. Kept by the dialog, so trying again starts there. */
export type ReadyPictures = Map<string, { path: string; blob: Blob }>;

/**
 * Uploads the pictures of a file and returns the chapters as the API takes them, with the final paths. First all of them
 * are made ready, so nothing is uploaded when one cannot be used.
 */
export async function uploadChapterPictures(
  { input, pictures }: ChapterUpload,
  ready: ReadyPictures,
  onProgress: (message: string) => void
): Promise<ImportChaptersInput> {
  if (pictures.size === 0) return input;
  checkCanName();
  const errors: Record<string, string[]> = {};
  let count = 0;
  // One after the other: a large photo takes 200 MB of memory while it is drawn.
  for (const [name, { bytes, place }] of pictures) {
    onProgress(`Đang chuẩn bị hình ${++count}/${pictures.size}...`);
    if (ready.has(name)) continue;
    try {
      const blob = await shrinkPicture(new File([bytes], name));
      ready.set(name, { path: await pathOf(blob), blob });
    } catch (error) {
      if (!(error instanceof PictureError)) throw error;
      (errors[place] ??= []).push(error.message);
    }
  }
  if (Object.keys(errors).length > 0) throw new ApiError(400, 'Có hình không dùng được.', undefined, errors);

  // The same picture under two names is one picture.
  const waiting = [...new Map([...ready].map(([name, picture]) => [picture.path, { ...picture, name }])).values()];
  const total = waiting.length;
  count = 0;
  let failure: Error | null = null;
  const work = async () => {
    for (let next = waiting.shift(); next && !failure; next = waiting.shift()) {
      onProgress(`Đang tải hình ${++count}/${total}...`);
      try {
        await uploadPicture(next.path, next.blob);
      } catch (error) {
        // Not the error itself: no answer to an upload does not mean that the chapters may be there.
        failure ??= new Error(`Chưa nhập gì vào khóa học, vì không tải được hình "${next.name}": ${getUserErrorMessage(error, 'có lỗi.')}`);
      }
    }
  };
  await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, work));
  if (failure) throw failure;

  return mapTexts(input, (text, path, type) =>
    placeOf(path, type) === 'none'
      ? text
      : text.replace(PICTURE, (code, alt: string, target: string) => {
          const picture = ready.get(target.normalize());
          return picture ? `![${alt}](${picture.path})` : code;
        })
  ) as ImportChaptersInput;
}
