/**
 * Bộ đối chiếu trực quan Output thực tế khi bấm "Chạy thử (Run)" với Expected Output của Sample Test:
 * - Chuẩn hóa khoảng trắng cuối dòng và dòng trống cuối văn bản đúng theo quy tắc máy chấm VNOJ.
 * - Khi Input đang nhập trùng với một Sample Test của đề bài:
 *   + Báo xanh "Khớp Ví dụ mẫu #k" nếu giống hoàn toàn.
 *   + Báo lệch dòng cụ thể và hiển thị bảng so sánh từng dòng (Output của bạn vs Output chuẩn) nếu sai khác.
 */
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { RunCodeResponse, TestCase } from '@/types/api';

function normalizeJudgeLines(text: string): string[] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd());
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

export function RunOutputDiff({
  customInput,
  runResult,
  sampleTestCases,
}: {
  customInput: string;
  runResult: RunCodeResponse;
  sampleTestCases: TestCase[];
}) {
  if (runResult.verdict !== 'OK') {
    const messages = {
      CE: 'Biên dịch thất bại (CE).',
      RE: 'Chương trình gặp lỗi khi chạy (RE).',
      TLE: 'Chạy thử vượt giới hạn thời gian (TLE).',
    };
    const output = [runResult.compileOutput, runResult.stderr, runResult.stdout].filter(Boolean).join('\n');
    return (
      <div role="alert" className="space-y-2">
        <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{messages[runResult.verdict]}</p>
        {output && (
          <pre className="min-h-[86px] p-3 rounded-lg bg-rose-950 text-rose-200 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
            {output}
          </pre>
        )}
      </div>
    );
  }

  if (runResult.stderr) {
    return (
      <pre className="min-h-[116px] p-3 rounded-lg bg-rose-950/90 text-amber-200 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
        {`[STDERR]\n${runResult.stderr}`}
      </pre>
    );
  }

  const inputNorm = customInput.replace(/\r\n/g, '\n');
  const matchedIdx = sampleTestCases.findIndex(
    (tc) => tc.input.replace(/\r\n/g, '\n') === inputNorm
  );
  const matchedSample = matchedIdx >= 0 ? sampleTestCases[matchedIdx] : null;

  if (!matchedSample) {
    return (
      <pre className="min-h-[116px] p-3 rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
        {runResult.stdout}
      </pre>
    );
  }

  const actualLines = normalizeJudgeLines(runResult.stdout);
  const expectedLines = normalizeJudgeLines(matchedSample.expectedOutput);
  const maxLines = Math.max(actualLines.length, expectedLines.length, 1);

  let firstDiffLine: number | null = null;
  for (let i = 0; i < maxLines; i++) {
    if ((actualLines[i] ?? '') !== (expectedLines[i] ?? '')) {
      firstDiffLine = i + 1;
      break;
    }
  }

  const isMatched = firstDiffLine === null;

  if (isMatched) {
    return (
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Khớp hoàn toàn Ví dụ mẫu #{matchedIdx + 1}
        </div>
        <pre className="min-h-[86px] p-3 rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
          {runResult.stdout}
        </pre>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
        <AlertTriangle className="w-3.5 h-3.5" />
        Lệch kết quả với Ví dụ mẫu #{matchedIdx + 1} (khác từ dòng {firstDiffLine})
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-slate-900 border border-rose-800/70 p-2.5 overflow-x-auto">
          <div className="text-[10px] font-bold uppercase text-rose-400 mb-1">Output của bạn</div>
          <div className="font-mono text-xs space-y-0.5">
            {Array.from({ length: maxLines }).map((_, idx) => {
              const a = actualLines[idx] ?? '';
              const e = expectedLines[idx] ?? '';
              const diff = a !== e;
              return (
                <div
                  key={idx}
                  className={`px-1.5 py-0.5 rounded ${
                    diff ? 'bg-rose-950 text-rose-200' : 'text-slate-200'
                  }`}
                >
                  <span className="text-slate-500 select-none mr-2">{idx + 1}</span>
                  {a || <span className="italic text-slate-500">(trống)</span>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg bg-slate-900 border border-emerald-800/70 p-2.5 overflow-x-auto">
          <div className="text-[10px] font-bold uppercase text-emerald-400 mb-1">
            Output mẫu #{matchedIdx + 1}
          </div>
          <div className="font-mono text-xs space-y-0.5">
            {Array.from({ length: maxLines }).map((_, idx) => {
              const a = actualLines[idx] ?? '';
              const e = expectedLines[idx] ?? '';
              const diff = a !== e;
              return (
                <div
                  key={idx}
                  className={`px-1.5 py-0.5 rounded ${
                    diff ? 'bg-emerald-950/80 text-emerald-200' : 'text-slate-200'
                  }`}
                >
                  <span className="text-slate-500 select-none mr-2">{idx + 1}</span>
                  {e || <span className="italic text-slate-500">(trống)</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
