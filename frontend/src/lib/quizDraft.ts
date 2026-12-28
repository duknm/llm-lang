// LỊCH SỬ THAY ĐỔI
// 2026-12-28: nháp đã ghi được mà không còn thì coi là bài đã xong, không lấy lại bản trong bộ nhớ
// 2026-12-28: tạo file

import { useEffect, useRef, useState } from 'react';

/** Of this page load. The tab opened last holds an attempt. */
const TAB_ID = Math.random().toString(36).slice(2);

/**
 * The attempt at a timed quiz that is under way, so that it survives a reload or a closed tab. Kept per user and lesson
 * in localStorage. When that is blocked or full, nothing here fails: the attempt just cannot be resumed.
 */
export interface QuizDraft {
  /** Milliseconds, like Date.now(). */
  deadline: number;
  /** The limit when the attempt started; the author may have changed it since. */
  minutes: number;
  /** By question id. */
  answers: Record<string, string>;
  /** The tab that holds the attempt: only that one writes the draft and submits. */
  owner: string;
  /** Submitting after the deadline was tried, so it is never tried again without a click. */
  sent: boolean;
}

export const quizDraftKey = (userId: string, lessonId: string) => `llm_quiz_draft_${userId}_${lessonId}`;

/** Null when there is none, or it cannot be read. */
export function parseQuizDraft(json: string | null): QuizDraft | null {
  try {
    const draft = JSON.parse(json ?? 'null') as Partial<QuizDraft> | null;
    if (
      !draft ||
      !Number.isFinite(draft.deadline) ||
      !Number.isFinite(draft.minutes) ||
      typeof draft.owner !== 'string' ||
      typeof draft.answers !== 'object' ||
      !draft.answers ||
      !Object.values(draft.answers).every((answer) => typeof answer === 'string')
    ) {
      return null;
    }
    return {
      // Further away than the whole limit only when the clock of the device was set back.
      deadline: Math.min(draft.deadline!, Date.now() + draft.minutes! * 60_000),
      minutes: draft.minutes!,
      answers: draft.answers,
      owner: draft.owner,
      sent: draft.sent === true,
    };
  } catch {
    return null;
  }
}

export function readQuizDraft(key: string): QuizDraft | null {
  try {
    return parseQuizDraft(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** False when it could not be saved. */
export function writeQuizDraft(key: string, draft: QuizDraft): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function removeQuizDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Blocked, so nothing was saved there either.
  }
}

/**
 * Keeps an attempt in step with its draft, also when another tab opens it. Without a draft (no time limit) nothing is
 * saved. `onClaim` gets the attempt as this tab takes it over: when it is shown, and by `claim`.
 */
export function useQuizDraft(
  key: string,
  initial: QuizDraft | null,
  isResumed: boolean,
  onClaim: (draft: QuizDraft) => void
) {
  const draft = useRef(initial);
  /** Never saved so far. Once it was, a missing draft means that the attempt is over. */
  const isNew = useRef(!isResumed);
  const isStored = useRef(false);
  /** Who has the attempt; null until this tab has taken it. */
  const [holder, setHolder] = useState<'here' | 'elsewhere' | 'ended' | null>(initial ? null : 'here');

  const store = (next: QuizDraft) => {
    draft.current = next;
    const isSaved = writeQuizDraft(key, next);
    if (isSaved) isNew.current = false;
    return isSaved;
  };

  const claim = () => {
    if (!draft.current) return;
    const current = readQuizDraft(key) ?? (isNew.current ? draft.current : null);
    if (!current) return setHolder('ended');
    const claimed = { ...current, owner: TAB_ID };
    isStored.current = store(claimed);
    setHolder('here');
    onClaim(claimed);
  };

  /** Read again every time: the storage event may not have arrived yet. */
  const isMine = () => {
    if (!draft.current || !isStored.current) return true;
    const stored = readQuizDraft(key);
    if (stored?.owner === TAB_ID) return true;
    setHolder(stored ? 'elsewhere' : 'ended');
    return false;
  };

  useEffect(() => {
    claim();
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) isMine();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
    // Once per attempt: the form is mounted again for the next one.
  }, []);

  return {
    holder,
    claim,
    /** False, and nothing is saved, when another tab has the attempt or it is over. */
    save: (changes: Partial<Pick<QuizDraft, 'answers' | 'sent'>>) => {
      if (!isMine()) return false;
      if (draft.current && store({ ...draft.current, ...changes })) isStored.current = true;
      return true;
    },
    wasSent: () => draft.current?.sent === true,
    /** The attempt is over, in every tab. */
    finish: () => {
      if (draft.current) removeQuizDraft(key);
      draft.current = null;
    },
  };
}
