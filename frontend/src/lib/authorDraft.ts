// LỊCH SỬ THAY ĐỔI
// 2026-12-29: soạn tiếp nháp cũ thì vẫn giữ bản gốc của nó
// 2026-12-29: tạo file, giữ bản nháp bài giảng đang soạn trên máy

import { useEffect, useRef, useState } from 'react';

/** Of this page load. */
const TAB_ID = Math.random().toString(36).slice(2);

const PREFIX = 'llm_author_draft_';
const SAVE_DELAY_MS = 500;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** What an author has written and not saved yet. Only in this browser, so that closing the tab loses nothing. */
export interface AuthorDraft<T> {
  /** Milliseconds, like Date.now(). */
  savedAt: number;
  /** The tab that wrote it last. Saving in another tab leaves it alone. */
  owner: string;
  /** What it started from, to notice when the server has something else by now. */
  base: T;
  content: T;
}

/** The fields of a lesson that are written by hand. */
export type LessonText = { title: string; videoUrl: string; contentMarkdown: string };

/** `item` is the id of the lesson, or `new-<chapter id>` for one that does not exist yet. */
export const lessonDraftKey = (userId: string, item: string) => `${PREFIX}${userId}_lesson_${item}`;

/** As the API stores it, and with the line ends of a text box: neither is a change. */
const normalize = (text: LessonText): LessonText => ({
  title: text.title.trim(),
  videoUrl: text.videoUrl.trim(),
  contentMarkdown: text.contentMarkdown.replace(/\r\n?/g, '\n'),
});

export function isSameLessonText(a: LessonText, b: LessonText): boolean {
  const [first, second] = [normalize(a), normalize(b)];
  return (Object.keys(first) as (keyof LessonText)[]).every((field) => first[field] === second[field]);
}

const isLessonText = (value: unknown): value is LessonText => {
  const text = value as LessonText | null | undefined;
  return [text?.title, text?.videoUrl, text?.contentMarkdown].every((field) => typeof field === 'string');
};

/** Null when there is none, or it cannot be read. */
export function readLessonDraft(key: string): AuthorDraft<LessonText> | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null') as AuthorDraft<LessonText> | null;
    return draft && Number.isFinite(draft.savedAt) && isLessonText(draft.base) && isLessonText(draft.content) ? draft : null;
  } catch {
    return null;
  }
}

export function removeDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Blocked, so nothing was saved there either.
  }
}

function removeOwnDraft(key: string): void {
  if (readLessonDraft(key)?.owner === TAB_ID) removeDraft(key);
}

/** A full localStorage would also break staying logged in, so forgotten drafts go after 30 days. */
export function removeOldDrafts(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    for (const key of keys) {
      if (!key?.startsWith(PREFIX)) continue;
      try {
        const { savedAt } = JSON.parse(localStorage.getItem(key)!) as { savedAt: number };
        if (savedAt < Date.now() - MAX_AGE_MS) localStorage.removeItem(key);
      } catch {
        // Not readable: leave it, the next draft of that lesson replaces it.
      }
    }
  } catch {
    // Blocked.
  }
}

/**
 * Keeps what is being written: half a second after the last change, and at once when the page is hidden or left. The key
 * is the one of the first render, because the user may be gone, or someone else, by the time of the last write.
 *
 * `server` is the text when the editor was opened: the same again is no change. `base` is what the draft started from. For
 * one that was taken up again that is older, and must stay so, or nobody is told any more that it overwrites newer text.
 */
export function useLessonDraft(key: string, server: LessonText, base: LessonText, content: LessonText) {
  const [firstKey] = useState(key);
  const [isKept, setIsKept] = useState(true);
  const isChanged = !isSameLessonText(content, server);
  /** What still has to be done to the stored draft. */
  const pending = useRef<(() => boolean) | null>(null);

  const flush = () => {
    const isDone = pending.current?.() ?? true;
    // Tried again before leaving: there may be room by then.
    if (isDone) pending.current = null;
    return isDone;
  };

  // Also after the first render: a draft that is taken up again now belongs to this tab.
  useEffect(() => {
    pending.current = () => {
      if (!isChanged) {
        removeOwnDraft(firstKey);
        return true;
      }
      try {
        const draft: AuthorDraft<LessonText> = { savedAt: Date.now(), owner: TAB_ID, base, content };
        localStorage.setItem(firstKey, JSON.stringify(draft));
        return true;
      } catch {
        return false;
      }
    };
    const timeout = setTimeout(() => setIsKept(flush()), SAVE_DELAY_MS);
    return () => clearTimeout(timeout);
    // `server` and `base` never change while the editor is open.
  }, [content.title, content.videoUrl, content.contentMarkdown]);

  useEffect(() => {
    const flushHidden = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flushHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flushHidden);
      flush();
    };
  }, []);

  return {
    isChanged,
    /** False once a write failed: localStorage is blocked or full. */
    isKept,
    /** Writes what is missing. False when it could not. */
    flush,
    /** After saving, or after giving the changes up. */
    remove: () => {
      pending.current = null;
      removeOwnDraft(firstKey);
    },
  };
}
