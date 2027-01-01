// LỊCH SỬ THAY ĐỔI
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
 * Waits for all that `paper` is drawn with. Returns the pictures that could not be loaded, and whether a font is missing.
 */
export async function waitForPaper(paper: HTMLElement, paths: string[]): Promise<{ broken: string[]; lacksFont: boolean }> {
  const loaded = await Promise.all(paths.map(loadPicture));
  // The same files, but these have sizes of their own to wait for.
  await Promise.all(
    [...paper.querySelectorAll('img')].map(
      (image) =>
        image.complete ||
        within(
          new Promise<boolean>((resolve) => {
            image.addEventListener('load', () => resolve(true));
            image.addEventListener('error', () => resolve(false));
          }),
          false
        )
    )
  );
  // Fonts are only asked for once something is laid out with them.
  void paper.offsetHeight;
  const fonts = document.fonts as FontFaceSet | undefined;
  await within(Promise.resolve(fonts?.ready), undefined);
  return {
    broken: paths.filter((_, index) => !loaded[index]),
    lacksFont: fonts ? [...fonts].some(({ status }) => status === 'error' || status === 'loading') : false,
  };
}

/** Asks for them again, past what the browser remembers of the failure. */
export const reloadPictures = (paths: string[]) =>
  Promise.all(paths.map((path) => fetch(pictureUrl(path), { cache: 'reload' }).catch(() => undefined)));

/** 4, 2 or 1 columns: as many as the widest option leaves room for. */
export const columnsFor = (width: number, gap: number, widestOption: number) =>
  [4, 2].find((columns) => widestOption <= (width - gap * (columns - 1)) / columns) ?? 1;

/** By the real widths: counting letters goes wrong with formulas, pictures and Chinese. */
export function arrangeOptions(paper: HTMLElement): void {
  for (const list of paper.querySelectorAll<HTMLElement>('[data-options]')) {
    const options = [...list.children] as HTMLElement[];
    for (const option of options) option.classList.add('is-measured');
    const widest = Math.max(...options.map((option) => option.getBoundingClientRect().width));
    for (const option of options) option.classList.remove('is-measured');
    const columns = columnsFor(list.getBoundingClientRect().width, parseFloat(getComputedStyle(list).columnGap) || 0, widest);
    list.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  }
}
