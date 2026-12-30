// LỊCH SỬ THAY ĐỔI
// 2026-12-30: lời báo không có khoảng trắng thừa quanh đáp án
// 2026-12-30: tạo file, đọc số theo bộ ca chung với backend, kiểm tra đáp án của người dạy

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findNumberProblem, readNumbers } from '@/lib/numberAnswer';

// The backend runs the same cases (NumberAnswerTests.cs).
const cases = JSON.parse(
  readFileSync('../backend/tests/Application.Tests/Quizzes/number-cases.json', 'utf8')
) as { text: string; numbers: string[][] | null }[];

it('has cases', () => expect(cases.length).toBeGreaterThan(80));

it.each(cases.map(({ text, numbers }) => ({ name: text.slice(0, 20), text, numbers })))('reads "$name"', ({ text, numbers }) => {
  const found = readNumbers(text)?.map((meanings) => meanings.map(([a, b]) => `${a}/${b}`).sort()) ?? null;
  expect(found).toEqual(numbers?.map((meanings) => [...meanings].sort()) ?? null);
});

describe('findNumberProblem', () => {
  // The same texts as in NumberAnswerTests.cs.
  it.each([
    ['3,142', null],
    ['1000', null],
    ['1 200/100', null],
    ['1; 2; 3; 4; 5; 6', null],
    ['1.234', 'Đáp án "1.234" có nhiều cách hiểu. Hãy viết 1234 hoặc 1,234.'],
    ['2; -0.500; -1.050', 'Đáp án "2; -0.500; -1.050" có nhiều cách hiểu. Hãy viết -1050 hoặc -1,05.'],
    ['1 200/300', 'Đáp án "1 200/300" có nhiều cách hiểu. Hãy viết 4 hoặc 5/3.'],
    ['5 cm', 'Đáp án "5 cm" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị.'],
    ['  1.234 ', 'Đáp án "1.234" có nhiều cách hiểu. Hãy viết 1234 hoặc 1,234.'],
    [' 5 cm\n', 'Đáp án "5 cm" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị.'],
    ['1;2;3;4;5;6;7', 'Đáp án "1;2;3;4;5;6;7" có quá nhiều số, tối đa 6 số.'],
  ])('%s', (answer, problem) => expect(findNumberProblem(answer)).toBe(problem));

  it('writes numbers that can be read again with one meaning', () => {
    for (const { numbers } of cases) {
      for (const meanings of numbers ?? []) {
        if (meanings.length < 2) continue;
        const text = cases.find((c) => c.numbers?.some((n) => n === meanings))!.text;
        const advice = /Hãy viết (.*)\.$/.exec(findNumberProblem(text)!)![1].split(' hoặc ');
        expect(advice.map((a) => readNumbers(a)!.map((n) => n.map(([x, y]) => `${x}/${y}`)))).toEqual(
          expect.arrayContaining(meanings.map((m) => [[m]]))
        );
      }
    }
  });
});
