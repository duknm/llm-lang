// LỊCH SỬ THAY ĐỔI
// 2026-12-29: hook nhận riêng bản trên máy chủ và bản gốc của nháp
// 2026-12-29: tạo file, bản nháp bài giảng trên máy: khi nào ghi, xóa, và của ai

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { isSameLessonText, lessonDraftKey, readLessonDraft, removeOldDrafts, useLessonDraft, type LessonText } from '@/lib/authorDraft';

const KEY = lessonDraftKey('u-an', 'l-1');
const base: LessonText = { title: 'Bài 1', videoUrl: '', contentMarkdown: 'Nội dung' };
const DAY = 24 * 60 * 60 * 1000;
const stored = (savedAt: number, content = { ...base, title: 'Nháp' }) =>
  JSON.stringify({ savedAt, owner: 'other-tab', base, content });

const open = (key = KEY) =>
  renderHook(({ draftKey, content }) => useLessonDraft(draftKey, base, base, content), {
    initialProps: { draftKey: key, content: base },
  });
const wait = () => act(() => vi.advanceTimersByTime(1000));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Writing a draft', () => {
  it('writes nothing when a lesson is only opened and closed', () => {
    const { unmount } = open();
    wait();
    act(() => void window.dispatchEvent(new Event('pagehide')));
    unmount();
    expect(localStorage).toHaveLength(0);
  });

  it('writes a moment after the last change, and removes it once everything is as before', () => {
    const { rerender, result } = open();
    rerender({ draftKey: KEY, content: { ...base, title: 'Bài 1 mới' } });
    expect(result.current.isChanged).toBe(true);
    expect(readLessonDraft(KEY)).toBeNull();
    wait();
    expect(readLessonDraft(KEY)).toMatchObject({ base, content: { title: 'Bài 1 mới' } });

    // The API trims it: not a change.
    rerender({ draftKey: KEY, content: { ...base, title: 'Bài 1 ' } });
    expect(result.current.isChanged).toBe(false);
    wait();
    expect(localStorage).toHaveLength(0);
  });

  it.each([
    ['the page is closed', () => void window.dispatchEvent(new Event('pagehide'))],
    [
      'the tab is hidden',
      () => {
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      },
    ],
  ])('writes at once when %s', (_, leave) => {
    const { rerender } = open();
    rerender({ draftKey: KEY, content: { ...base, title: 'Vội' } });
    act(leave);
    expect(readLessonDraft(KEY)?.content.title).toBe('Vội');
  });

  it('keeps the key it was opened with when the user changes or is gone', () => {
    const { rerender, unmount } = open();
    rerender({ draftKey: KEY, content: { ...base, title: 'Của An' } });
    rerender({ draftKey: lessonDraftKey('u-binh', 'l-1'), content: { ...base, title: 'Của An, thêm' } });
    wait();
    rerender({ draftKey: lessonDraftKey(undefined as unknown as string, 'l-1'), content: { ...base, title: 'Của An, hết' } });
    unmount();
    expect(localStorage).toHaveLength(1);
    expect(readLessonDraft(KEY)?.content.title).toBe('Của An, hết');
  });

  it('says when it could not be kept, and tries again before leaving', () => {
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Full.', 'QuotaExceededError');
    });
    const { rerender, result } = open();
    expect(result.current.isKept).toBe(true);
    rerender({ draftKey: KEY, content: { ...base, title: 'Dài quá' } });
    wait();
    expect(result.current.isKept).toBe(false);
    expect(result.current.flush()).toBe(false);
    setItem.mockRestore();
    expect(result.current.flush()).toBe(true);
    expect(readLessonDraft(KEY)?.content.title).toBe('Dài quá');
  });

  it('removes only its own draft after saving, not a newer one of another tab', () => {
    const { rerender, result, unmount } = open();
    rerender({ draftKey: KEY, content: { ...base, title: 'Tab này' } });
    wait();
    localStorage.setItem(KEY, stored(Date.now()));
    act(() => result.current.remove());
    unmount();
    expect(readLessonDraft(KEY)?.content.title).toBe('Nháp');
  });
});

describe('Reading a draft', () => {
  it.each(['{', 'null', '[]', '{"savedAt":1}', JSON.stringify({ savedAt: 1, owner: '', base, content: { title: 1 } })])(
    'ignores one that is broken: %s',
    (text) => {
      localStorage.setItem(KEY, text);
      expect(readLessonDraft(KEY)).toBeNull();
    }
  );

  it('ignores a browser that blocks localStorage', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('Denied.', 'SecurityError');
    });
    expect(readLessonDraft(KEY)).toBeNull();
  });

  it('does not take other line ends for a change', () => {
    expect(isSameLessonText({ ...base, contentMarkdown: 'a\r\nb' }, { ...base, contentMarkdown: 'a\nb' })).toBe(true);
    expect(isSameLessonText({ ...base, contentMarkdown: 'a\n' }, { ...base, contentMarkdown: 'a' })).toBe(false);
  });
});

it('removes drafts older than 30 days, and touches nothing else', () => {
  const now = Date.now();
  localStorage.setItem(KEY, stored(now - 31 * DAY));
  localStorage.setItem(lessonDraftKey('u-an', 'l-2'), stored(now - 29 * DAY));
  localStorage.setItem(lessonDraftKey('u-an', 'l-3'), '{broken');
  localStorage.setItem(lessonDraftKey('u-an', 'l-4'), 'null');
  localStorage.setItem('llm_quiz_draft_x', stored(now - 90 * DAY));
  localStorage.setItem('other', '{broken');

  removeOldDrafts();

  expect(localStorage.getItem(KEY)).toBeNull();
  expect(localStorage).toHaveLength(5);
});
