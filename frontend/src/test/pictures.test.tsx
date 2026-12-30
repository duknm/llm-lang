// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca mô tả có [ ], chuỗi dài, hình lỗi trong cửa sổ phóng to, cửa sổ đang lưu
// 2026-12-30: tạo file, hình trong quiz và bài giảng: nhận đúng dạng đường dẫn, phóng to, lựa chọn là hình, hình không tải được, cửa sổ chồng nhau

import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttemptQuestions } from '@/components/AttemptQuestions';
import { MarkPreview } from '@/components/MarkPreview';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { MarkedText, formulaLabel, hasMarks } from '@/components/MarkedText';
import { QuizQuestionField } from '@/components/QuizQuestionField';
import { Modal } from '@/components/ui/primitives';
import { FORMULA_TEMPLATES, findFormulaProblem, hasFormulas, insertTemplate, splitFormulas } from '@/lib/formulas';
import { findPicturePaths, findPictures, namePictures, removePicture } from '@/lib/pictures';
import type { QuizQuestion } from '@/types/api';

const path = (n: number, extension = 'png') => `/images/${n.toString(16).padStart(32, '0')}.${extension}`;
const picture = (n: number, alt = `Hình ${n}`) => `![${alt}](${path(n)})`;
const show = (text: string) => render(<p><MarkedText text={text} /></p>).container;
const images = (root: Element = document.body) => [...root.querySelectorAll('img')].map((img) => [img.getAttribute('src'), img.alt]);
const zoom = (alt: string) => screen.getByRole('button', { name: `Phóng to hình: ${alt}` });

beforeEach(() => {
  // jsdom has no layout, and the dialog only moves the focus between visible elements.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
});
afterEach(() => vi.restoreAllMocks());

describe('A picture in a quiz text', () => {
  it.each([
    '![a](https://other.test/a.png)',
    '![a](//other.test/images/00000000000000000000000000000001.png)',
    `![a](https://web.test${path(1)})`,
    '![a](javascript:alert(1))',
    '![a](data:image/png;base64,AAAA)',
    '![a](/images/1.png)',
    `![a](${path(1, 'svg')})`,
    `![a](${path(171).toUpperCase()})`,
    `![a](${path(1)}?x=1)`,
    `![a](${path(1)} "t")`,
    `![a]( ${path(1)})`,
    `![a](/images/../images${path(1).slice(7)})`,
    `![a [b](${path(1)})`,
    `![a] b](${path(1)})`,
    `![a [b [c]]](${path(1)})`,
    `![a [b\nc]](${path(1)})`,
    `![a\nb](${path(1)})`,
    `[a](${path(1)})`,
    `<img src="${path(1)}">`,
  ])('is only one of the web itself: %j stays as it was written', (text) => {
    const root = show(text);
    expect(root.textContent).toBe(text);
    expect(root.querySelector('img')).toBeNull();
    expect(namePictures(text)).toBe(text);
  });

  it('shows every type, and two in one line', () => {
    show(`Cho ${picture(1)} và ![](${path(2, 'webp')})![ảnh](${path(3, 'jpg')}).`);
    expect(images()).toEqual([[path(1), 'Hình 1'], [path(2, 'webp'), ''], [path(3, 'jpg'), 'ảnh']]);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Phóng to hình: Hình 1', 'Phóng to hình', 'Phóng to hình: ảnh']);
  });

  it('keeps what is in the description as text', () => {
    const alt = 'giá $5$, "hai" <b>ba</b> \\$ $x$';
    const root = show(`${picture(1, alt)} $y$`);
    expect(images()).toEqual([[path(1), alt]]);
    expect(root.querySelectorAll('.formula')).toHaveLength(1);
    expect(root.querySelector('b')).toBeNull();
  });

  it.each(['Đoạn thẳng [AB]', 'Trục số từ [0, 1]', '[a] và [b]', '[]', 'x [b] y'])('can have pairs of brackets in its description: %s', (alt) => {
    const text = `Cho ${picture(1, alt)}${picture(2)}.`;
    show(text);
    expect(images()).toEqual([[path(1), alt], [path(2), 'Hình 2']]);
    expect(namePictures(text)).toBe(`Cho [hình: ${alt}][hình: Hình 2].`);
    expect(removePicture(text, path(1))).toBe(`Cho ${picture(2)}.`);
  });

  it('works inside marks', () => {
    const root = show(`[b]Xem ${picture(1)}[/b]`);
    expect(images(root.querySelector('strong')!)).toEqual([[path(1), 'Hình 1']]);
  });

  it('stands between formulas, and is never part of one', () => {
    const kinds = (text: string) => splitFormulas(text).map((p) => (p.picture ? 'hình' : p.text === null ? `<${p.tex}>` : p.text));
    expect(kinds(`$x$${picture(1)}$y$`)).toEqual(['<x>', 'hình', '<y>']);
    expect(kinds(`$a ${picture(1)} b$`)).toEqual(['$a ', 'hình', ' b$']);
    // The lonely $ before the picture must not hide what comes after it.
    expect(kinds(`$a ${picture(1)} $x$`)).toEqual(['$a ', 'hình', ' ', '<x>']);
    expect(kinds(`$$\nx ${picture(1)}\n$$`).filter((k) => k.startsWith('<'))).toEqual([]);
    expect(kinds(`$$x$$ ${picture(1)}`)).toEqual(['$$x$$ ', 'hình']);
    const text = `a ${picture(1)}\n$x$`;
    expect(splitFormulas(text).map(({ start, end }) => text.slice(start, end)).join('')).toBe(text);
    expect(hasFormulas(picture(1, '$x$'))).toBe(false);
    expect(findFormulaProblem(picture(1, '$\\frac$'))).toBeNull();
  });

  it('is left alone by the formula buttons', () => {
    const text = `Cho ${picture(1, 'giá $5')} x`;
    const inside = text.indexOf('giá');
    for (const template of FORMULA_TEMPLATES) {
      expect(insertTemplate(text, inside, inside, template)).toEqual({ refusal: expect.stringContaining('giữa hình') });
      expect(insertTemplate(text, 0, text.length, template)).toEqual({ refusal: expect.stringContaining('giữa hình') });
      const change = insertTemplate(text, text.length, text.length, template);
      expect(change).toHaveProperty('insert');
      if ('refusal' in change) continue;
      const after = text.slice(0, change.from) + change.insert + text.slice(change.to);
      expect(splitFormulas(after).filter((p) => p.picture)).toHaveLength(1);
      expect(hasFormulas(after)).toBe(true);
    }
  });

  it('is named where there are only words', () => {
    expect(formulaLabel(`[b]Cho[/b] ${picture(1, 'tam giác')} và $x$`)).toBe('Cho [hình: tam giác] và x');
    expect(namePictures(`${picture(1, ' ')}${picture(2, 'b')}`)).toBe('[hình][hình: b]');
  });

  it('copes with a very long text that only looks like pictures', () => {
    for (const text of ['!['.repeat(50_000), '![a]('.repeat(20_000), `![a](/images/`.repeat(8000), picture(1).repeat(1200)]) {
      const start = performance.now();
      splitFormulas(text);
      expect(performance.now() - start).toBeLessThan(2000);
    }
  });

  it.each(['![', '[', '![[', '![a[', '![a[b]', '![a]', '![[a]](', '[]', '![a [b] ', '![a](/images/', '//', '/images/'])(
    'is looked for in one pass: 20,000 characters of %j',
    (part) => {
      const text = part.repeat(Math.ceil(20_000 / part.length));
      const start = performance.now();
      findPictures(text);
      findPictures(`![${text}`);
      findPicturePaths(text);
      expect(performance.now() - start).toBeLessThan(100);
    }
  );

  it('says what it showed when it cannot be loaded, and the text goes on', () => {
    const root = show(`Trước ${picture(1, 'tam giác')} sau`);
    fireEvent.error(root.querySelector('img')!);
    expect(root).toHaveTextContent('Trước tam giác Không tải được hình sau');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has no button below a field, where it would become part of its label', () => {
    const { container } = render(<MarkPreview text={picture(1)} />);
    expect(images(container)).toEqual([[path(1), 'Hình 1']]);
    expect(container.querySelector('button')).toBeNull();
    expect(hasMarks(picture(1))).toBe(true);
  });
});

describe('A picture in a lesson', () => {
  const lesson = (content: string) => render(<MemoryRouter><MarkdownRenderer content={content} /></MemoryRouter>).container;

  it('can be enlarged, and one of another site is shown as before', () => {
    lesson(`${picture(1)}\n\n![Ngoài](https://other.test/a.png "Tên")`);
    expect(images()).toEqual([[path(1), 'Hình 1'], ['https://other.test/a.png', 'Ngoài']]);
    expect(screen.getAllByRole('button')).toEqual([zoom('Hình 1')]);
    const other = screen.getByRole('img', { name: 'Ngoài' });
    expect([other.className, other.title]).toEqual(['', 'Tên']);
  });

  it('is only a link inside a link', () => {
    lesson(`[${picture(1)}](https://other.test) ${picture(2)}`);
    expect(within(screen.getByRole('link')).queryByRole('button')).toBeNull();
    expect(images(screen.getByRole('link'))).toEqual([[path(1), 'Hình 1']]);
    zoom('Hình 2');
  });
});

describe('Enlarging', () => {
  it('opens next to the page and closes with Escape, the button, and a click outside', async () => {
    const user = userEvent.setup();
    const root = show(picture(1, 'tam giác'));
    for (const close of [
      () => user.keyboard('{Escape}'),
      () => user.click(screen.getByRole('button', { name: 'Đóng hộp thoại' })),
      () => user.click(screen.getByRole('dialog').parentElement!),
    ]) {
      zoom('tam giác').focus();
      await user.keyboard('{Enter}');
      const dialog = screen.getByRole('dialog', { name: 'Hình phóng to' });
      expect(root.contains(dialog)).toBe(false);
      await user.click(within(dialog).getByRole('img'));
      await close();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(zoom('tam giác')).toHaveFocus();
    }
  });

  it('switches between fitting the window and its own size', () => {
    show(picture(1));
    fireEvent.click(zoom('Hình 1'));
    const image = within(screen.getByRole('dialog')).getByRole('img');
    expect(image).toHaveClass('object-contain');
    fireEvent.click(screen.getByRole('button', { name: 'Cỡ thật' }));
    expect(image).toHaveClass('max-w-none');
    fireEvent.click(screen.getByRole('button', { name: 'Vừa khung' }));
    expect(image).toHaveClass('object-contain');
  });

  it('says in the window as well that the picture cannot be loaded', () => {
    show(picture(1, 'Đoạn [0, 1]'));
    fireEvent.click(zoom('Đoạn [0, 1]'));
    const dialog = screen.getByRole('dialog');
    fireEvent.error(within(dialog).getByRole('img'));
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(within(dialog).getByRole('group', { name: 'Vùng xem hình' })).toHaveTextContent('Đoạn [0, 1] Không tải được hình');
    // Light letters in the dark theme.
    expect(dialog.querySelector('.bg-white')).toBeNull();
  });

  it('keeps the question behind it: no arrow key goes on, and Escape closes one window at a time', async () => {
    const user = userEvent.setup();
    const question = (id: string) => ({ id, state: 'wrong' as const, prompt: `Câu ${id} ${picture(1)}`, givenAnswer: 'a', correctAnswers: ['b'] });
    render(<AttemptQuestions questions={[question('a'), question('b')]} language={null} isOwn />);
    await user.click(screen.getByRole('button', { name: 'Câu 1, sai' }));
    await user.click(zoom('Hình 1'));
    const dialogs = screen.getAllByRole('dialog');
    expect(dialogs).toHaveLength(2);
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(dialogs[0]).toHaveTextContent('Câu a');
    // The focus goes round in the upper window only.
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(dialogs[1]).toContainElement(document.activeElement as HTMLElement);
    }
    await user.keyboard('{Escape}');
    expect(screen.getAllByRole('dialog')).toEqual([dialogs[0]]);
    expect(zoom('Hình 1')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(dialogs[0]).toHaveTextContent('Câu b');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Dialogs above each other', () => {
  function Two({ onFirst, onSecond }: { onFirst: () => void; onSecond: () => void }) {
    const [isSecondOpen, setIsSecondOpen] = useState(false);
    return (
      <>
        {/* The second one comes first in the page. */}
        <Modal open={isSecondOpen} title="Hai" onClose={() => { setIsSecondOpen(false); onSecond(); }}><input aria-label="ô hai" /></Modal>
        <Modal open title="Một" onClose={onFirst}><button onClick={() => setIsSecondOpen(true)}>mở</button></Modal>
      </>
    );
  }

  it('the last one opened is on top and gets the keys, wherever it is in the page', async () => {
    const user = userEvent.setup();
    const [onFirst, onSecond] = [vi.fn(), vi.fn()];
    render(<Two onFirst={onFirst} onSecond={onSecond} />);
    const layer = (name: string) => Number(screen.getByRole('dialog', { name }).parentElement!.style.zIndex || 50);
    await user.click(screen.getByRole('button', { name: 'mở' }));
    expect(layer('Hai')).toBeGreaterThan(layer('Một'));
    await user.tab();
    await user.tab();
    expect(screen.getByRole('dialog', { name: 'Hai' })).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    expect([onFirst.mock.calls.length, onSecond.mock.calls.length]).toEqual([0, 1]);
    expect(screen.getByRole('button', { name: 'mở' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onFirst).toHaveBeenCalledTimes(1);
    // Once more: closing has taken it off the list.
    await user.click(screen.getByRole('button', { name: 'mở' }));
    await user.keyboard('{Escape}');
    expect([onFirst.mock.calls.length, onSecond.mock.calls.length]).toEqual([1, 2]);
  });

  it('a click outside closes only a dialog that says so', () => {
    const onFirst = vi.fn();
    render(<Two onFirst={onFirst} onSecond={vi.fn()} />);
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(onFirst).not.toHaveBeenCalled();
  });
});

it('a dialog that is saving stays open when the click is next to it', () => {
  const onClose = vi.fn();
  const dialog = (isBusy: boolean) => <Modal open closesOutside isBusy={isBusy} title="Một" onClose={onClose}>x</Modal>;
  const { rerender } = render(dialog(true));
  fireEvent.click(screen.getByRole('dialog').parentElement!);
  expect(onClose).not.toHaveBeenCalled();
  rerender(dialog(false));
  fireEvent.click(screen.getByRole('dialog').parentElement!);
  expect(onClose).toHaveBeenCalledTimes(1);
});

describe('An option with a picture', () => {
  const question: QuizQuestion = {
    id: 'q', type: 'SingleChoice', prompt: 'Hình nào?', audioText: null, options: [picture(1, 'tam giác'), `${picture(2, 'tròn')} $x$`, 'chữ'], passageId: null,
  };
  function Field({ onChange }: { onChange: (value: string) => void }) {
    const [value, setValue] = useState('');
    return (
      <QuizQuestionField
        question={question} number={1} language={null} voice={null} value={value} disabled={false}
        onChange={(next) => { setValue(next); onChange(next); }}
      />
    );
  }

  it('is chosen by a tap on its picture and sent as it was written; the button next to it only enlarges', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);
    await user.click(screen.getByRole('img', { name: 'tam giác' }));
    expect(onChange.mock.calls).toEqual([[question.options[0]]]);
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(zoom('tròn'));
    await user.click(within(screen.getByRole('dialog')).getByRole('img'));
    await user.keyboard('{Escape}');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('radio').map((radio) => (radio as HTMLInputElement).checked)).toEqual([true, false, false]);
  });

  it('has the description in its name, once', () => {
    render(<Field onChange={vi.fn()} />);
    expect(screen.getByRole('radio', { name: 'A. [hình: tam giác]' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'B. [hình: tròn] x' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'C. chữ' })).not.toHaveAttribute('aria-label');
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});
