// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm ca câu và bài đọc đã sửa sau lần làm, câu trả lời không còn trong các lựa chọn, câu đã đổi đề nằm giữa một bài đọc
// 2026-12-29: thêm ca lựa chọn đã chọn khi không có kết quả chấm, câu bỏ trống
// 2026-12-29: cửa sổ không đổi bề ngang khi chuyển câu
// 2026-12-29: tạo file, lưới số câu và cửa sổ một câu của lần làm: bộ lọc, Trước / Sau, phím, focus, bài đọc giữ chỗ, giọng đọc

import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttemptQuestions } from '@/components/AttemptQuestions';
import type { AttemptQuestion, AttemptState } from '@/components/AttemptQuestions';
import type { Language } from '@/types/api';

const english: Language = { code: 'en', name: 'Tiếng Anh', nativeName: 'English', direction: 'ltr', fontFamily: 'Inter', ttsLocale: 'en-US' };
const passage = (id: string, title: string | null = null) => ({ id, title, content: `Text of ${id}`, source: null });
const first = passage('p-1', 'A [u]trip[/u]');
const second = passage('p-2');
const question = (id: string, state: AttemptState | null, extra: Partial<AttemptQuestion> = {}): AttemptQuestion => ({
  id, state, prompt: `Prompt ${id}`, givenAnswer: state === 'skipped' ? '' : `given ${id}`, correctAnswers: [`right ${id}`], ...extra,
});
/** 1 alone, 2 to 4 about the first passage, 5 about the second, 6 deleted. */
const questions = [
  question('a', 'correct', { audioText: 'hello' }),
  question('b', 'wrong', { passage: first }),
  question('c', 'correct', { passage: first }),
  question('d', 'wrong', { passage: first }),
  question('e', 'skipped', { passage: second }),
  question('f', 'wrong', { change: 'Deleted', correctAnswers: [] }),
];

const speech = { getVoices: vi.fn(), speak: vi.fn(), cancel: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() };
const show = (list = questions, isOwn = true) => render(<AttemptQuestions questions={list} language={english} isOwn={isOwn} />);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const dialog = () => screen.getByRole('dialog');
const press = (key: string, target: Element = document.activeElement!, init = {}) => fireEvent.keyDown(target, { key, ...init });
const cells = (region = screen.getByRole('region', { name: /./ })) =>
  within(region).queryAllByRole('button').map((cell) => cell.getAttribute('aria-label'));

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom has no layout, and the dialog only moves the focus between visible elements.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  speech.getVoices.mockReturnValue([{ lang: 'en-US', name: 'test' }]);
  vi.stubGlobal('speechSynthesis', speech);
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('The numbers', () => {
  it('are grouped by passage, with how many were right', () => {
    show();
    const groups = screen.getAllByRole('region').map((region) => [region.querySelector('h2')!.textContent!.replace(/\s+/g, ' '), cells(region)]);
    expect(groups).toEqual([
      ['Câu không thuộc bài đọc 1/1 đúng', ['Câu 1, đúng']],
      ['Bài đọc 1: A trip 1/3 đúng', ['Câu 2, sai', 'Câu 3, đúng', 'Câu 4, sai']],
      ['Bài đọc 2 0/1 đúng', ['Câu 5, bỏ trống']],
      ['Câu đã xóa khỏi quiz 0/1 đúng', ['Câu 6, sai']],
    ]);
  });

  it('keep their number and the counts of their group under a filter', () => {
    show();
    expect(within(screen.getByRole('group', { name: 'Lọc câu' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Tất cả (6)', 'Sai (3)', 'Bỏ trống (1)', 'Đúng (2)',
    ]);
    click('Sai (3)');
    const regions = screen.getAllByRole('region');
    expect(regions.map((region) => cells(region))).toEqual([['Câu 2, sai', 'Câu 4, sai'], ['Câu 6, sai']]);
    expect(regions[0]).toHaveTextContent('1/3 đúng');
  });

  it('say when a filter leaves nothing, and need no headings without passages', () => {
    show([question('a', 'correct')]);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    click('Sai (0)');
    expect(screen.getByRole('status')).toHaveTextContent('Không có câu nào.');
  });

  it('claim nothing about a question without a result', () => {
    show([question('a', null, { correctAnswers: null })]);
    click('Câu 1');
    expect(within(dialog()).getByRole('status')).toHaveTextContent('Câu 1 1/1');
    expect(dialog()).not.toHaveTextContent(/Đúng|Sai|Đáp án/);
  });
});

describe('What changed since the attempt', () => {
  it('is said above a passage, and only above that one', () => {
    show([
      question('a', 'wrong', { passage: { ...first, isEdited: true } }),
      question('b', 'wrong', { passage: { ...second, isEdited: false } }),
    ], false);
    click('Câu 1, sai');
    const text = () => screen.getByRole('region', { name: 'Bài đọc' });
    expect(text()).toHaveTextContent('Bài đọc này đã thay đổi sau lần làm, nội dung lúc đó có thể khác.A tripText of p-1');
    click('Sau');
    expect(text()).not.toHaveTextContent('đã thay đổi');
  });

  const changed = question('c', 'wrong', { change: 'PromptChanged', correctAnswers: [] });

  it('does not split a passage around a question whose passage is not known', () => {
    show([question('a', 'correct', { passage: first }), changed, question('b', 'wrong', { passage: first })], false);
    expect(screen.getAllByRole('region').map((region) => [region.getAttribute('aria-label'), cells(region)])).toEqual([
      ['Bài đọc 1', ['Câu 1, đúng', 'Câu 3, sai']],
      ['Câu đã sửa đề sau lần làm', ['Câu 2, sai']],
    ]);
  });

  it('leaves such a question in its place when there are no passages', () => {
    show([question('a', 'correct'), changed, question('b', 'wrong')], false);
    expect(cells()).toEqual(['Câu 1, đúng', 'Câu 2, sai', 'Câu 3, sai']);
  });
});

describe('One question', () => {
  it('goes back and forward through what the filter shows, and stops at the ends', () => {
    show();
    click('Sai (3)');
    click('Câu 2, sai');
    expect(within(dialog()).getByRole('status')).toHaveTextContent('Câu 2 Sai 1/3 câu sai');
    expect(screen.getByRole('button', { name: 'Trước' })).toHaveAttribute('aria-disabled', 'true');
    click('Trước');
    click('Sau');
    expect(screen.getByRole('dialog', { name: 'Câu 4' })).toHaveTextContent('Prompt d');
    click('Sau');
    expect(screen.getByRole('dialog', { name: 'Câu 6' })).toHaveTextContent('Prompt f');
    expect(screen.getByRole('button', { name: 'Sau' })).toHaveAttribute('aria-disabled', 'true');
    click('Sau');
    expect(screen.getByRole('dialog', { name: 'Câu 6' })).toBeInTheDocument();
  });

  it('gives the focus back to the number that was open last, not the one that opened it', async () => {
    const actor = userEvent.setup();
    show();
    await actor.click(screen.getByRole('button', { name: 'Câu 2, sai' }));
    await actor.click(screen.getByRole('button', { name: 'Sau' }));
    await actor.keyboard('{ArrowRight}');
    expect(screen.getByRole('dialog', { name: 'Câu 4' })).toBeInTheDocument();
    await actor.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu 4, sai' })).toHaveFocus();
  });

  it('keeps the place in a passage while its questions change, and starts anew with another one', () => {
    show();
    click('Câu 2, sai');
    const text = () => screen.getByRole('region', { name: 'Bài đọc' });
    const body = () => screen.getByRole('region', { name: 'Câu hỏi' });
    const [shownText, shownBody] = [text(), body()];
    shownText.scrollTop = 120;
    click('Sau');
    expect(text()).toBe(shownText);
    expect(text().scrollTop).toBe(120);
    // The question itself starts at its top.
    expect(body()).not.toBe(shownBody);
    click('Sau');
    click('Sau');
    expect(text()).not.toBe(shownText);
    expect(text()).toHaveTextContent('Text of p-2');
    click('Sau');
    expect(screen.queryByRole('region', { name: 'Bài đọc' })).not.toBeInTheDocument();
  });

  it('is as wide without a passage as with one, so the buttons stay in place', () => {
    show();
    click('Câu 1, đúng');
    const width = () => dialog().className.split(' ').filter((name) => name.includes('max-w-'));
    const without = width();
    click('Sau');
    expect(screen.getByRole('region', { name: 'Bài đọc' })).toBeInTheDocument();
    expect(width()).toEqual(without);
  });

  it('listens to the arrow keys, but not with a modifier or on the listening button', () => {
    show();
    click('Câu 1, đúng');
    const opened = () => dialog().querySelector('h3')!.textContent;
    const listen = screen.getByRole('button', { name: 'Nghe' });
    listen.focus();
    press('ArrowRight');
    expect(opened()).toBe('Câu 1');
    dialog().focus();
    press('ArrowRight', undefined, { altKey: true });
    expect(opened()).toBe('Câu 1');
    press('ArrowLeft');
    expect(opened()).toBe('Câu 1');
    press('ArrowRight');
    expect(opened()).toBe('Câu 2');
    // Still works after the pane that had the focus is gone.
    screen.getByRole('region', { name: 'Câu hỏi' }).focus();
    press('ArrowRight');
    expect(screen.getByRole('region', { name: 'Câu hỏi' })).toHaveFocus();
    press('ArrowLeft');
    expect(opened()).toBe('Câu 2');
  });

  it('stops the voice when another question comes up', () => {
    show();
    click('Câu 1, đúng');
    click('Nghe');
    expect(speech.speak).toHaveBeenCalledTimes(1);
    speech.cancel.mockClear();
    click('Sau');
    expect(speech.cancel).toHaveBeenCalled();
  });

  describe('with options', () => {
    const options = ['one', 'two', 'three'];
    /** Text, whether it has an icon, and its colors. */
    const lines = () =>
      within(dialog()).getAllByRole('listitem').map((line) => [
        line.textContent!.replace(/\s+/g, ' ').trim(),
        line.querySelector('svg') !== null,
        ['danger', 'success', 'raised'].filter((tone) => line.className.includes(tone)).join(),
      ]);

    it('says which one was wrong and which one is right', () => {
      show([question('a', 'wrong', { options, givenAnswer: 'one', correctAnswers: ['two'] })]);
      click('Câu 1, sai');
      expect(lines()).toEqual([['A. one Bạn chọn', true, 'danger'], ['B. two Đáp án đúng', true, 'success'], ['C. three', false, '']]);
    });

    it.each([
      ['there is no result', null, null],
      ['it was right with the answers of then', 'correct', ['two']],
    ] as const)('does not call the chosen one wrong when %s', (_, state, right) => {
      show([question('a', state, { options, givenAnswer: 'one', correctAnswers: right && [...right] })]);
      click(state ? 'Câu 1, đúng' : 'Câu 1');
      expect(lines()[0]).toEqual(['A. one Bạn chọn', false, 'raised']);
    });

    const teacherSees = (state: AttemptState, extra: Partial<AttemptQuestion>) => {
      show([question('a', state, { options, change: 'Edited', ...extra })], false);
      fireEvent.click(screen.getByRole('button', { name: /^Câu 1/ }));
    };
    const EDITED = 'Câu này đã thay đổi sau lần làm, đáp án lúc đó có thể khác.';

    it('says that an edited question has changed, and calls its answer the one of today', () => {
      teacherSees('wrong', { givenAnswer: 'one', correctAnswers: ['two'] });
      expect(dialog()).toHaveTextContent(EDITED);
      expect(lines()).toEqual([['A. one Đã chọn', true, 'danger'], ['B. two Đáp án hiện tại', true, 'success'], ['C. three', false, '']]);
      expect(dialog()).not.toHaveTextContent('Đã trả lời');
    });

    it('does not say so about a question that has not changed', () => {
      teacherSees('correct', { change: 'Unchanged', givenAnswer: 'two', correctAnswers: ['two'] });
      expect(dialog()).not.toHaveTextContent(EDITED);
      expect(lines()[1]).toEqual(['B. two Đã chọn, đúng', true, 'success']);
    });

    it.each([
      ['wrong', 'two', 'Sai', ['B. two Đã chọn · Đáp án hiện tại', true, 'success']],
      ['correct', 'one', 'Đúng', ['A. one Đã chọn', false, 'raised']],
    ] as const)('keeps the grade of then, %s, when the answers of today say otherwise', (state, givenAnswer, verdict, line) => {
      teacherSees(state, { givenAnswer, correctAnswers: ['two'] });
      expect(within(dialog()).getByRole('status')).toHaveTextContent(`Câu 1 ${verdict} 1/1`);
      expect(lines()).toContainEqual([...line]);
      expect(dialog()).not.toHaveTextContent('Đã chọn, đúng');
    });

    it('keeps an answer that is no longer among the options', () => {
      teacherSees('wrong', { givenAnswer: '[u]o[/u]ld', correctAnswers: ['two'] });
      expect(dialog()).toHaveTextContent('Đã trả lời: old');
      expect(lines().map(([text]) => text)).toEqual(['A. one', 'B. two Đáp án hiện tại', 'C. three']);
    });

    it('says that nothing was answered, and still shows the right one', () => {
      teacherSees('skipped', { change: 'Unchanged', givenAnswer: ' ', correctAnswers: ['two'] });
      expect(dialog()).toHaveTextContent('Đã trả lời: (bỏ trống)');
      expect(lines()).toEqual([['A. one', false, ''], ['B. two Đáp án đúng', true, 'success'], ['C. three', false, '']]);
    });

    it.each(['skipped', null] as const)('calls none of them chosen when nothing was answered: %s', (state) => {
      show([question('a', state, { options: ['', ...options], givenAnswer: '', correctAnswers: null })]);
      click(state ? 'Câu 1, bỏ trống' : 'Câu 1');
      expect(dialog()).not.toHaveTextContent('Bạn chọn');
    });
  });

  it('shows typed answers as they were typed, and does not repeat a right one to the learner', () => {
    show([question('a', 'wrong', { options: [], givenAnswer: '[u]x[/u]', correctAnswers: ['b', 'bb'] }), question('b', 'correct', { options: [] })]);
    click('Câu 1, sai');
    expect(screen.getByText('[u]x[/u]')).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Bạn trả lời: [u]x[/u]Đáp án đúng: b / bb');
    click('Sau');
    expect(dialog()).not.toHaveTextContent('Đáp án');
  });
});
