// LỊCH SỬ THAY ĐỔI
// 2026-12-30: khóa không gắn ngôn ngữ thì chỉ hiện khi bài có từ
// 2026-12-29: chỉ tới tab Từ vựng thay cho nút cũ
// 2026-12-24: màu theo vai trò, cảnh báo và lỗi có icon
// 2026-12-23: số câu tự giảm theo chỗ còn lại
// 2026-12-23: tạo file

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { StatusText } from '@/components/StatusText';
import { Button, Input } from '@/components/ui/primitives';
import { generateQuestions, hasNoReadings } from '@/lib/quizGenerator';
import type { GeneratedQuestion, GeneratedQuiz, QuestionKind, SkipReason } from '@/lib/quizGenerator';
import type { LessonWord } from '@/types/api';

const KINDS: { kind: QuestionKind; label: string; note?: string }[] = [
  { kind: 'chooseMeaning', label: 'Cho từ, chọn nghĩa' },
  { kind: 'chooseWord', label: 'Cho nghĩa, chọn từ' },
  { kind: 'listen', label: 'Nghe, chọn từ' },
  { kind: 'typeWord', label: 'Cho nghĩa, gõ từ' },
  { kind: 'typeReading', label: 'Cho từ, gõ phiên âm', note: 'khó gõ dấu thanh trên điện thoại' },
];

const SKIP_REASONS: Record<SkipReason, string> = {
  noReading: 'thiếu phiên âm',
  noWrongOption: 'không đủ lựa chọn sai',
  tooManyAnswers: 'có hơn 10 đáp án đúng',
};

function GeneratorForm({
  words,
  existing,
  room,
  onGenerate,
}: {
  words: LessonWord[];
  existing: GeneratedQuestion[];
  room: number;
  onGenerate: (questions: GeneratedQuestion[]) => void;
}) {
  const [kinds, setKinds] = useState<QuestionKind[]>(['chooseMeaning', 'chooseWord', 'listen', 'typeWord']);
  const [wantedCount, setWantedCount] = useState(words.length);
  // Follows the room left, or the browser would refuse the number after the quiz has grown.
  const count = Math.min(wantedCount, Math.max(room, 1));
  const [result, setResult] = useState<(GeneratedQuiz & { wanted: number }) | null>(null);

  const isUnsureListening =
    hasNoReadings(words) && (kinds.includes('listen') || Boolean(result?.questions.some((q) => q.audioText)));

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const made = generateQuestions(words, kinds, count, Math.random, existing);
        setResult({ ...made, wanted: count });
        if (made.questions.length > 0) onGenerate(made.questions);
      }}
    >
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-semibold">Dạng câu</legend>
        {KINDS.map(({ kind, label, note }) => (
          <label key={kind} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={kinds.includes(kind)}
              onChange={(e) => setKinds((prev) => (e.target.checked ? [...prev, kind] : prev.filter((k) => k !== kind)))}
            />
            <span>
              {label}
              {note && <span className="text-ink-muted"> ({note})</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          <span>Số câu</span>
          <Input
            required
            type="number"
            min={1}
            max={Math.max(room, 1)}
            className="w-24"
            value={count || ''}
            onChange={(e) => setWantedCount(Number(e.target.value))}
          />
        </label>
        <Button type="submit" size="sm" disabled={kinds.length === 0 || room <= 0}>
          Tạo câu hỏi
        </Button>
        <span className="text-xs text-ink-muted">
          {room > 0 ? `Bài có ${words.length} từ. Quiz còn chỗ cho ${room} câu.` : 'Quiz đã đủ 100 câu.'}
        </span>
      </div>
      {isUnsureListening && (
        <StatusText tone="warning" role="alert">
          Danh sách không có phiên âm nên không loại được từ đồng âm, hãy xem lại các câu nghe trước khi lưu.
        </StatusText>
      )}
      {result && (
        <div role="status" className="space-y-1 text-sm">
          <p className="font-medium">
            Đã thêm {result.questions.length}/{result.wanted} câu vào cuối quiz.
            {result.questions.length > 0 && ' Bấm "Lưu quiz" để ghi lại.'}
          </p>
          {result.skipped.map(({ kind, reason, count: skippedCount }) => (
            <p key={`${kind}-${reason}`} className="text-ink-soft">
              {KINDS.find((k) => k.kind === kind)?.label}: bỏ qua {skippedCount} từ {SKIP_REASONS[reason]}.
            </p>
          ))}
        </div>
      )}
    </form>
  );
}

/** Makes quiz questions from the saved words of the lesson and hands them over as drafts. */
export function QuizGeneratorPanel({
  lessonId,
  isHiddenWithoutWords,
  existing,
  room,
  onGenerate,
}: {
  lessonId: string;
  /** For a course without a language: then most lessons will never have words. */
  isHiddenWithoutWords: boolean;
  /** Questions already in the quiz, so that they are not made again. */
  existing: GeneratedQuestion[];
  /** How many questions still fit in the quiz. */
  room: number;
  onGenerate: (questions: GeneratedQuestion[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const saved = useQuery({
    queryKey: ['manage-lesson-words', lessonId],
    queryFn: () => apiClient.getManageLessonWords(lessonId),
    enabled: isOpen || isHiddenWithoutWords,
    staleTime: Infinity,
    gcTime: 0,
  });

  if (isHiddenWithoutWords && !isOpen && !saved.data?.words.length) return null;
  if (!isOpen) {
    return (
      <Button type="button" variant="outline" onClick={() => setIsOpen(true)}>
        <Sparkles className="w-4 h-4" /> Tạo câu hỏi từ danh sách từ
      </Button>
    );
  }

  return (
    <section
      aria-label="Tạo câu hỏi từ danh sách từ"
      className="rounded-xl border border-accent bg-accent-soft p-4 space-y-3"
    >
      <h4 className="text-sm font-semibold">Tạo câu hỏi từ danh sách từ</h4>
      {saved.isLoading ? (
        <p role="status" className="text-sm text-ink-muted">
          Đang tải danh sách từ...
        </p>
      ) : !saved.data ? (
        <div className="space-y-2">
          <StatusText tone="danger" role="alert">
            {getUserErrorMessage(saved.error, 'Không tải được danh sách từ.')}
          </StatusText>
          <Button type="button" variant="outline" size="sm" disabled={saved.isFetching} onClick={() => void saved.refetch()}>
            Tải lại
          </Button>
        </div>
      ) : saved.data.words.length === 0 ? (
        <p className="text-sm text-ink-soft">
          Bài này chưa có từ nào được lưu. Hãy thêm ở tab "Từ vựng" của bài học.
        </p>
      ) : (
        <GeneratorForm words={saved.data.words} existing={existing} room={room} onGenerate={onGenerate} />
      )}
    </section>
  );
}
