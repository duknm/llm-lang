// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, đường dẫn, loại và tên của hình; dùng chung cho trình duyệt và Function

/**
 * What a picture of the web is. Also used by functions/images/[[path]].ts, which runs at Cloudflare: no imports here, and
 * nothing that only a browser has.
 */
export type PictureType = 'png' | 'jpg' | 'webp';

export const MAX_PICTURE_BYTES = 500 * 1024;

const NAME = /^[0-9a-f]{32}\.(?:png|jpg|webp)$/;

export const isPictureName = (name: string) => NAME.test(name);

export const picturePath = (name: string) => `/images/${name}`;

/** The name in a path such as "/images/<id>.png". Null when it is anything else, also a picture of another site. */
export function pictureNameOf(path: string): string | null {
  const name = path.startsWith('/images/') ? path.slice('/images/'.length) : '';
  return isPictureName(name) ? name : null;
}

const startsWith = (bytes: Uint8Array, start: number[], at = 0) => start.every((byte, i) => bytes[at + i] === byte);

/** By the first bytes: the name of a file and its Content-Type can say anything. Null for all other types. */
export function pictureTypeOf(bytes: Uint8Array): PictureType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpg';
  // "RIFF", four bytes with the size, "WEBP".
  return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8) ? 'webp' : null;
}

/** Made from the content, so the same picture always has the same name and is stored once. */
export async function makePictureName(bytes: Uint8Array, type: PictureType): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const id = [...hash.subarray(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${id}.${type}`;
}
