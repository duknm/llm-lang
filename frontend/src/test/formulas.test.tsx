// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, công thức trong chữ của quiz: nhận ra công thức, hiện, báo sai, chèn mẫu

import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkedText, formulaLabel } from '@/components/MarkedText';
import { QuizQuestionField } from '@/components/QuizQuestionField';
import { FORMULA_TEMPLATES, findFormulaProblem, hasFormulas, insertTemplate, splitFormulas } from '@/lib/formulas';

/** Formulas as <tex> and, on their own line, <<tex>>. */
const split = (source: string) =>
  splitFormulas(source).map(({ text, tex, isBlock }) => text ?? (isBlock ? `<<${tex}>>` : `<${tex}>`));
const show = (text: string) => render(<p><MarkedText text={text} /></p>).container;
const sources = (root: Element) => [...root.querySelectorAll('annotation')].map((a) => a.textContent);

afterEach(() => vi.restoreAllMocks());

describe('What is a formula', () => {
  it.each([
    'Plastic bags – 0.2$', '$5 and $10', '$5-$10', '0.2$-0.5$', 'from $5 to $10', 'It costs $5.', '$5, $10 or $15.', '$', '$$', '$$$$',
    'a $ b $ c', '$ x$', '$x $', 'costs 5$ or $6', '$x\ny$', 'a $$x$$ b', '$$x$$ b', '$$\n\n$$', '$$x\n\ny$$', '$$x',
  ])('not in %j: it stays as it was written', (text) => {
    expect(hasFormulas(text)).toBe(false);
    expect(split(text).join('')).toBe(text);
    const root = show(text);
    expect(root.textContent).toBe(text);
    expect(root.querySelector('.katex')).toBeNull();
  });

  it.each([
    ['$x$', ['<x>']],
    ['Tính $\\frac{1}{2}$ và $x^2$.', ['Tính ', '<\\frac{1}{2}>', ' và ', '<x^2>', '.']],
    ['($x$)', ['(', '<x>', ')']],
    ['$5$', ['<5>']],
    ['$x$$y$', ['<x>', '<y>']],
    ['2$x$', ['2$x$']],
    ['$x$2', ['$x$2']],
    ['giá \\$5 và $x$', ['giá $5 và ', '<x>']],
    ['\\$x\\$', ['$x$']],
    ['$a\\$b$', ['<a\\$b>']],
    ['$$x$$', ['<<x>>']],
    ['Cho\n$$\nx^2\n$$\nTính x.', ['Cho', '<<\nx^2\n>>', 'Tính x.']],
    ['Cho\n  $$x$$  \n\nTính', ['Cho', '<<x>>', '\nTính']],
    ['$$x$$\n$$y$$', ['<<x>>', '<<y>>']],
  ])('in %j', (text, pieces) => expect(split(text)).toEqual(pieces));

  it('knows where each piece stands', () => {
    const text = 'a \\$ $x$\n$$y$$\nb';
    expect(splitFormulas(text).filter((p) => p.text === null).map(({ start, end }) => text.slice(start, end))).toEqual(['$x$', '$$y$$']);
  });

  it('copes with a very long text without a pair', () => {
    const start = performance.now();
    expect(hasFormulas('$a '.repeat(3333))).toBe(false);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('Showing a formula', () => {
  it('works inside marks, and keeps marks inside a formula for the formula', () => {
    const root = show('[u]Tính $x^2$[/u] và $[b]x[/b]$');
    expect(sources(root.querySelector('u')!)).toEqual(['x^2']);
    expect(root.querySelector('strong')).toBeNull();
    expect(sources(root)[1]).toBe('[b]x[/b]');
    expect(root.querySelectorAll('math')).toHaveLength(2);
  });

  it('gives a formula on its own line a block without empty lines around it', () => {
    const root = show('Cho\n$$\\frac{1}{2}$$\nTính');
    const block = root.querySelector('.formula-block')!;
    expect(block.querySelector('.katex-display')).not.toBeNull();
    expect([block.previousSibling!.textContent, block.nextSibling!.textContent]).toEqual(['Cho', 'Tính']);
  });

  it.each([
    '$<img src=x onerror=alert(1)>$', '$\\href{javascript:alert(1)}{x}$', '$\\url{javascript:alert(1)}$',
    '$\\includegraphics{https://example.test/a.png}$', '$\\htmlStyle{position:fixed}{x}$', '$\\frac{<script>alert(1)</script>}{$',
  ])('never turns %j into a tag, a link or a picture', (text) => {
    const root = show(text);
    expect(root.querySelector('.katex, .katex-error')).not.toBeNull();
    expect(root.querySelector('img, a, script, [href], [src], [onerror]')).toBeNull();
    expect([...root.querySelectorAll<HTMLElement>('[style]')].filter(({ style }) => style.position === 'fixed')).toEqual([]);
  });

  it.each([
    ['broken', '$\\frac{1}{$', '\\frac{1}{'],
    ['nested too deeply', `$${'\\sqrt{'.repeat(1500)}${'}'.repeat(1500)}$`, '\\sqrt{\\sqrt{'],
    ['that never ends', '$\\def\\a{\\a\\a}\\a$', '\\a'],
  ])('one %s is shown as it was written, and the text around it stays', (_, formula, start) => {
    const root = show(`Trước ${formula} sau`);
    expect(root.textContent).toMatch(/^Trước /);
    expect(root.textContent).toContain(start);
    expect(root.textContent).toMatch(/ sau$/);
  });
});

describe('Telling the author', () => {
  it.each([
    ['Tính $\\frac{1}{2}$', null],
    ['Giá $5 and $10', null],
    ['Tính $\\frac{1}{$', 'Công thức "\\frac{1}{" viết chưa đúng, người học sẽ thấy nguyên mã.'],
    ['$x$ và $\\lonx$', 'Công thức "\\lonx" viết chưa đúng, người học sẽ thấy nguyên mã.'],
    ['Cho $$x^2$$ tính', 'Công thức $$...$$ phải đứng riêng một dòng. Trong dòng chữ thì dùng $...$.'],
    ['Cho \\$\\$x\\$\\$ nhé', null],
    ['Cho\n$$x^2$$\ntính', null],
  ])('%j', (text, problem) => expect(findFormulaProblem(text)).toBe(problem));
});

describe('An option with a formula', () => {
  const field = (options: string[]) =>
    render(
      <QuizQuestionField
        question={{ id: 'q', type: 'SingleChoice', prompt: 'P', audioText: null, options }}
        number={1} language={null} voice={null} value={options[0]} disabled={false} onChange={() => {}}
      />
    );

  it('has a name that is read once and tells 1/2 from 12, and keeps its value', () => {
    field(['$\\frac{1}{2}$', '[b]Là[/b] $12$', 'không [u]có[/u]']);
    expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'))).toEqual(['A. \\frac{1}{2}', 'B. Là 12', null]);
    expect(screen.getByRole('radio', { name: 'C. không có' })).toBeInTheDocument();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'A. \\frac{1}{2}' })).toBeChecked();
    expect(screen.getAllByRole<HTMLInputElement>('radio')[0].value).toBe('$\\frac{1}{2}$');
  });

  it('reads escaped dollars as dollars', () => expect(formulaLabel('\\$5 và $x$')).toBe('$5 và x'));
});

describe('Templates', () => {
  const template = (name: string) => FORMULA_TEMPLATES.find((t) => t.name === name)!;
  /** "|" in both texts is the cursor; "[...]" in the first is selected. */
  const use = (name: string, text: string) => {
    const start = text.search(/[|[]/);
    const end = text[start] === '|' ? start : text.indexOf(']') - 1;
    const value = text.replace(/[|[\]]/g, '');
    const { from, insert, cursor } = insertTemplate(value, start, end, template(name));
    const result = value.slice(0, from) + insert + value.slice(end);
    return `${result.slice(0, cursor)}|${result.slice(cursor)}`;
  };

  it.each([
    ['Phân số', 'Tính |', 'Tính $\\frac{|}{}$'],
    ['Phân số', 'Tính $x + |$', 'Tính $x + \\frac{|}{}$'],
    ['Phân số', 'Tính [a+b]', 'Tính $\\frac{a+b}{|}$'],
    ['Phân số', '$$\n|x\n$$', '$$\n\\frac{|}{}x\n$$'],
    ['Lũy thừa', '|', '$x^{|}$'],
    ['Lũy thừa', 'Tính 2|', 'Tính $2^{|}$'],
    ['Lũy thừa', 'Tính 0,5|', 'Tính $0,5^{|}$'],
    ['Lũy thừa', '$x|$', '$x^{|}$'],
    ['Độ', 'góc 30|', 'góc $30^\\circ$|'],
    ['Độ', '$30|$', '$30^\\circ |$'],
    ['Nhân', '$2 |$', '$2 \\times |$'],
    ['Căn', '$|$', '$\\sqrt{|}$'],
    ['Căn', '$a$|$b$', '$a$$\\sqrt{|}$$b$'],
    ['Căn', '|$x$', '$\\sqrt{|}$$x$'],
    ['Số pi', 'số |', 'số $\\pi$|'],
    // Next to a digit a $ would be a price.
    ['Số pi', '2|', '2 $\\pi$|'],
    ['Số pi', '|2', '$\\pi$ |2'],
    ['Số pi', '1|2', '1 $\\pi$ |2'],
    ['Căn', '$x$|', '$x$$\\sqrt{|}$'],
    ['Góc', '\\|', '\\ $\\widehat{|}$'],
  ])('%s into %j', (name, before, after) => expect(use(name, before)).toBe(after));

  it('are all drawn without an error, on the button and in a text', () => {
    for (const { tex, sign } of FORMULA_TEMPLATES) {
      expect(findFormulaProblem(`$${sign}$`)).toBeNull();
      expect(findFormulaProblem(`$${tex.replace('|', 'x').trim()}$`)).toBeNull();
    }
  });
});
