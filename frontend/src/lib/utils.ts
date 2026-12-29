// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm searchText để tìm không cần gõ hoa thường và dấu
// 2026-12-29: thêm officeErrorMessage
// 2026-12-24: languageTextProps nhận cả từ của thẻ ôn
// 2026-12-23: thêm languageTextProps
// 2026-12-23: thêm localDay

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Language } from '@/types/api';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Lower case and without diacritics, to compare what was typed with a title. Other scripts stay as they are. */
export const searchText = (input: string) =>
  input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .normalize('NFC');

export function slugify(input: string): string {
  return searchText(input)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** For an error of `lib/officeFile.ts`, known by its name: that module comes with libraries only authors download. */
export const officeErrorMessage = (error: unknown) =>
  error instanceof Error && error.name === 'OfficeFileError' ? error.message : 'Không đọc được file này.';

export function getYoutubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const trimmed = url.trim();
    if (trimmed.includes('youtube.com/embed/')) return trimmed;
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.slice(1);
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Start (inclusive) and end (exclusive) of the learner's local day. Date.setDate handles 23 and 25 hour days. */
export function localDay(now: Date): { start: Date; end: Date } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

/**
 * lang, dir and font for text that may mix Vietnamese with the language being learned. The app font comes first:
 * fonts such as Microsoft YaHei lack some Vietnamese letters, which would mix two fonts inside one word.
 * Characters the app font does not have, such as Chinese, still use the font of the language.
 */
export function languageTextProps(language: Pick<Language, 'code' | 'direction' | 'fontFamily'> | null | undefined) {
  if (!language) return {};
  return { lang: language.code, dir: language.direction, style: { fontFamily: `Inter, ${language.fontFamily}` } };
}
