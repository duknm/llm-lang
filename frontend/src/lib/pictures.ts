// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, tìm hình ![mô tả](/images/...) trong chữ

export interface Picture {
  /** On the web itself: "/images/<id>.png". */
  path: string;
  alt: string;
}

/** Only the pictures of the web itself: a quiz must not load anything from another site. See lib/pictureFile.ts for names. */
const PICTURE = /!\[([^[\]\n]*)\]\((\/images\/[0-9a-f]{32}\.(?:png|jpg|webp))\)/g;

export const findPictures = (text: string): (Picture & { start: number; end: number })[] =>
  [...text.matchAll(PICTURE)].map(({ 0: code, 1: alt, 2: path, index }) => ({ path, alt, start: index, end: index + code.length }));

export const hasPictures = (text: string) => findPictures(text).length > 0;

export const pictureCode = ({ path, alt }: Picture) => `![${alt}](${path})`;

/** What stands for a picture where there are only words. */
export const pictureLabel = (alt: string) => (alt.trim() ? `[hình: ${alt.trim()}]` : '[hình]');

/** The text with words in place of its pictures. */
export const namePictures = (text: string) => text.replace(PICTURE, (_, alt: string) => pictureLabel(alt));

/** The text without any picture that has this path. */
export const removePicture = (text: string, path: string) =>
  text.replace(PICTURE, (code, _, found: string) => (found === path ? '' : code));

const localUrls = new Map<string, string>();

/**
 * Shows a picture from this device until the page is loaded again. It may still be on its way to the store, which would
 * remember for a minute that there is no such picture.
 */
export function setLocalPicture(path: string, blob: Blob): void {
  if (!localUrls.has(path)) localUrls.set(path, URL.createObjectURL(blob));
}

export const pictureUrl = (path: string) => localUrls.get(path) ?? path;
