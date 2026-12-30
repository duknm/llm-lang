// LỊCH SỬ THAY ĐỔI
// 2026-12-30: PNG nhỏ có siêu dữ liệu dạng chữ (iTXt, zTXt, tEXt) cũng được vẽ lại
// 2026-12-30: tạo file, thu nhỏ hình trước khi tải lên, bỏ vị trí GPS

import { MAX_PICTURE_BYTES, makePictureName, picturePath, pictureTypeOf } from '@/lib/pictureFile';

/** Something about the chosen file that the user has to know. The message is ready to show. */
export class PictureError extends Error {}

const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** The camera of a phone makes up to 48 million. */
const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 1600;
const MIN_SIDE = 800;
const GOAL_BYTES = 200 * 1024;

export interface Encoding {
  width: number;
  height: number;
  quality: number;
}

/** What to try until it is small enough: first a lower quality, then a smaller picture. Never a larger one. */
export function encodingsFor(width: number, height: number): Encoding[] {
  const longest = Math.max(width, height);
  const at = (side: number, quality: number): Encoding => {
    const scale = Math.min(1, side / longest);
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality };
  };
  const start = Math.min(longest, MAX_SIDE);
  const encodings = [0.85, 0.7, 0.55].map((quality) => at(start, quality));
  for (let side = start * 0.8; side > MIN_SIDE; side *= 0.8) encodings.push(at(side, 0.55));
  if (start > MIN_SIDE) encodings.push(at(MIN_SIDE, 0.55));
  return encodings;
}

/** The first one that is as small as wanted, or else the last. Null when even that is too large to upload. */
export async function encodeSmall(width: number, height: number, encode: (encoding: Encoding) => Promise<Blob>): Promise<Blob | null> {
  let blob: Blob | null = null;
  for (const encoding of encodingsFor(width, height)) {
    blob = await encode(encoding);
    if (blob.size <= GOAL_BYTES) return blob;
  }
  return blob && blob.size <= MAX_PICTURE_BYTES ? blob : null;
}

/** A photo can have its place in any of them: the last three are texts, which many programs use for the same. */
const METADATA = ['eXIf', 'iTXt', 'zTXt', 'tEXt'];

/** Whether something is written into a PNG besides the picture. */
export function hasMetadata(png: Uint8Array): boolean {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  // After the 8 bytes of the signature: length, name, content and checksum of each chunk.
  for (let at = 8; at + 8 <= png.length; at += 12 + view.getUint32(at)) {
    if (METADATA.includes(String.fromCharCode(...png.subarray(at + 4, at + 8)))) return true;
  }
  return false;
}

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });

/** Draws the picture the way it is meant to be turned, which the browser reads from the file. */
async function draw(image: HTMLImageElement, { width, height, quality }: Encoding, type: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas.');
  if (type === 'image/jpeg') {
    // It has no transparency: without this, the background would be black.
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture.'))), type, quality)
  );
}

const quote = (file: File) => (file.name ? `"${file.name}"` : 'này');

/**
 * Makes a file ready for the web: at most 1600 pixels wide and high, about 200 KB. Every picture is drawn again, which
 * leaves out what a phone writes into a photo (such as the place). Except a small PNG without any of that: its lines
 * stay sharp that way.
 */
export async function shrinkPicture(file: File): Promise<Blob> {
  if (file.size > MAX_FILE_BYTES) throw new PictureError(`Hình ${quote(file)} nặng quá 25 MB.`);
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new PictureError(`Không đọc được file ${quote(file)}. Hãy chọn lại.`);
  }
  const url = URL.createObjectURL(file);
  try {
    const image = file.type === 'image/svg+xml' ? null : await loadImage(url).catch(() => null);
    if (!image?.naturalWidth) {
      throw new PictureError(`Không mở được ${quote(file)} thành hình. Hãy dùng hình PNG, JPEG hoặc WebP.`);
    }
    const { naturalWidth: width, naturalHeight: height } = image;
    if (width * height > MAX_PIXELS) throw new PictureError(`Hình ${quote(file)} quá lớn (trên 50 triệu điểm ảnh). Hãy thu nhỏ rồi chọn lại.`);

    const isSmall = Math.max(width, height) <= MAX_SIDE;
    if (isSmall && pictureTypeOf(bytes) === 'png') {
      if (file.size <= GOAL_BYTES && !hasMetadata(bytes)) return new Blob([bytes], { type: 'image/png' });
      const png = await draw(image, { width, height, quality: 1 }, 'image/png');
      if (png.size <= GOAL_BYTES) return png;
    }
    let type = 'image/webp';
    const blob = await encodeSmall(width, height, async (encoding) => {
      const drawn = await draw(image, encoding, type);
      if (drawn.type === type) return drawn;
      // Safari cannot write WebP and gives a PNG instead.
      type = 'image/jpeg';
      return draw(image, encoding, type);
    });
    if (!blob) throw new PictureError(`Hình ${quote(file)} vẫn nặng quá 500 KB sau khi thu nhỏ. Hãy cắt bớt hoặc chọn hình khác.`);
    return blob;
  } catch (error) {
    throw error instanceof PictureError ? error : new PictureError(`Trình duyệt không thu nhỏ được hình ${quote(file)}.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The path the store will give this picture, known before it is uploaded. */
export async function pathOf(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const type = pictureTypeOf(bytes);
  if (!type) throw new PictureError('Trình duyệt không thu nhỏ được hình này.');
  return picturePath(await makePictureName(bytes, type));
}

/** Browsers only allow the hash that names a picture on https and on localhost. */
export function checkCanName(): void {
  if (!globalThis.crypto?.subtle) {
    throw new PictureError('Trang đang mở bằng địa chỉ http nên trình duyệt không cho tải hình lên. Hãy mở web bằng địa chỉ https.');
  }
}
