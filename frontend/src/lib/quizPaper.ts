// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thu nhỏ công thức rộng hơn chỗ của nó; tải lại hình có giới hạn 30 giây; đợi hình, hình trong trang và font cùng lúc
// 2027-01-01: tạo file, chuẩn bị bản in của đề: hình nào ở câu nào, số cột lựa chọn, đợi font và hình

import { findPictures, pictureUrl } from '@/lib/pictures';
import { groupByPassage, questionRange } from '@/lib/quizPassages';
import type { ManageQuiz } from '@/types/api';

/** What is printed after the exam. */
export const ANSWER_PARTS = {
  none: 'Không in',
  table: 'Bảng đáp án',
  explained: 'Bảng đáp án kèm giải thích',
};
export type AnswerPart = keyof typeof ANSWER_PARTS;

export const passageOf = (quiz: ManageQuiz, passageId: string | null | undefined) =>
  quiz.passages?.find(({ id }) => id === passageId) ?? null;

export const paperGroups = (quiz: ManageQuiz) => groupByPassage(quiz.questions, (q) => passageOf(quiz, q.passageId));

/** From 1. Only the browser can read these out, paper cannot. */
export const listeningNumbers = (quiz: ManageQuiz) => quiz.questions.flatMap((q, index) => (q.audioText ? [index + 1] : []));

/** The path of every picture that will be on paper, with where it is: "Câu 3", "Bài đọc của câu 5 đến 9". */
export function printedPictures(quiz: ManageQuiz, hasExplanations: boolean): Map<string, string[]> {
  const places = new Map<string, string[]>();
  const add = (place: string, texts: (string | null)[]) => {
    for (const { path } of texts.flatMap((text) => findPictures(text ?? ''))) {
      const known = places.get(path) ?? [];
      if (!known.includes(place)) places.set(path, [...known, place]);
    }
  };
  for (const { passage, start, items } of paperGroups(quiz)) {
    if (passage) add(`Bài đọc của ${questionRange(start, items.length)}`, [passage.title, passage.content]);
    items.forEach((q, index) => {
      add(`Câu ${start + index + 1}`, [q.prompt, ...(q.type === 'SingleChoice' ? q.options : []), hasExplanations ? q.explanation : null]);
    });
  }
  return places;
}

/** Whoever has waited this long wants to print without the rest. */
const MAX_WAIT_MS = 30_000;
const within = <T>(promise: Promise<T>, fallback: T) =>
  new Promise<T>((resolve) => {
    const timeout = setTimeout(() => resolve(fallback), MAX_WAIT_MS);
    void promise.then((value) => {
      clearTimeout(timeout);
      resolve(value);
    });
  });

const loadPicture = (path: string) =>
  within(
    new Promise<boolean>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(true);
      image.onerror = () => resolve(false);
      image.src = pictureUrl(path);
    }),
    false
  );

/**
 * Waits for all that `paper` is drawn with, but not for the pictures of `late`. Returns the pictures that could not be
 * loaded, and whether a font is missing.
 */
export async function waitForPaper(
  paper: HTMLElement, paths: string[], late: string[]
): Promise<{ broken: string[]; lacksFont: boolean }> {
  const lateUrls = late.map(pictureUrl);
  // Fonts are only asked for once something is laid out with them.
  void paper.offsetHeight;
  const fonts = document.fonts as FontFaceSet | undefined;
  // All at once: one after the other, each could take its full time.
  const [loaded] = await Promise.all([
    Promise.all(paths.map((path) => !late.includes(path) && loadPicture(path))),
    // The same files, but these have sizes of their own to wait for.
    ...[...paper.querySelectorAll('img')]
      .filter((image) => !image.complete && !lateUrls.includes(image.getAttribute('src')!))
      .map((image) =>
        within(
          new Promise<boolean>((resolve) => {
            image.addEventListener('load', () => resolve(true));
            image.addEventListener('error', () => resolve(false));
          }),
          false
        )
      ),
    within(Promise.resolve(fonts?.ready), undefined),
  ]);
  return {
    broken: paths.filter((_, index) => !loaded[index]),
    lacksFont: fonts ? [...fonts].some(({ status }) => status === 'error' || status === 'loading') : false,
  };
}

/** Asks for them again, past what the browser remembers of the failure. Returns those that gave no answer in time. */
export async function reloadPictures(paths: string[]): Promise<string[]> {
  const isAnswered = await Promise.all(
    paths.map((path) => {
      const answer = fetch(pictureUrl(path), { cache: 'reload' }).then((response) => response.blob());
      return within(answer.then(() => true, () => true), false);
    })
  );
  return paths.filter((_, index) => !isAnswered[index]);
}

/** 4, 2 or 1 columns: as many as the widest option leaves room for. */
export const columnsFor = (width: number, gap: number, widestOption: number) =>
  [4, 2].find((columns) => widestOption <= (width - gap * (columns - 1)) / columns) ?? 1;

/** By the real widths: counting letters goes wrong with formulas, pictures and Chinese. */
function arrangeOptions(paper: HTMLElement): void {
  for (const list of paper.querySelectorAll<HTMLElement>('[data-options]')) {
    const options = [...list.children] as HTMLElement[];
    for (const option of options) option.classList.add('is-measured');
    const widest = Math.max(...options.map((option) => option.getBoundingClientRect().width));
    for (const option of options) option.classList.remove('is-measured');
    const columns = columnsFor(list.getBoundingClientRect().width, parseFloat(getComputedStyle(list).columnGap) || 0, widest);
    list.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  }
}

/** What a formula stands in: its line can only be as wide as that. */
function roomOf(formula: HTMLElement): number {
  let box = formula.parentElement!;
  while (getComputedStyle(box).display === 'inline') box = box.parentElement!;
  const { paddingLeft, paddingRight } = getComputedStyle(box);
  return box.clientWidth - (parseFloat(paddingLeft) || 0) - (parseFloat(paddingRight) || 0);
}

/**
 * To be called once everything is loaded. A formula goes on in the next line where it can, but a long fraction or root
 * cannot: it gets smaller. Chrome would print the whole exam smaller instead.
 */
export function arrangePaper(paper: HTMLElement): void {
  const formulas = [...paper.querySelectorAll<HTMLElement>('.formula, .formula-block')];
  for (const formula of formulas) formula.style.fontSize = '';
  arrangeOptions(paper);
  // Measured first and changed after that, or the browser would lay out the page again for each of them.
  const scales = formulas.map((formula) => {
    const widest = Math.max(0, ...[...formula.querySelectorAll('.base')].map((part) => part.getBoundingClientRect().width));
    return roomOf(formula) / widest;
  });
  formulas.forEach((formula, index) => {
    if (scales[index] < 1) formula.style.fontSize = `${Math.floor(scales[index] * 99)}%`;
  });
}
