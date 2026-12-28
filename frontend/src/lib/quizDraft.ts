// LỊCH SỬ THAY ĐỔI
// 2026-12-28: giành bài khi còn giờ thì bỏ dấu "đã nộp", để hết giờ vẫn tự nộp
// 2026-12-28: nháp nhớ thêm câu đang làm và câu đánh dấu; trang bài học biết nháp của tab khác và chỉ tự chuyển trang một lần mỗi lượt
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
  /** The question shown last, if any. */
  current: string | null;
  /** Ids of the questions to look at again. */
  flagged: string[];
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
      // Missing in older drafts. Nothing the attempt depends on, so neither makes it unreadable.
      current: typeof draft.current === 'string' ? draft.current : null,
      flagged: Array.isArray(draft.flagged) ? draft.flagged.filter((id) => typeof id === 'string') : [],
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

/** Another tab has the attempt, or had it before it was closed or reloaded: the two look the same from here. */
export const isHeldElsewhere = (draft: QuizDraft) => draft.owner !== TAB_ID;

const LATE_VISITS_KEY = 'llm_quiz_late_visits';
/** For when sessionStorage is blocked. */
const lateVisits = new Set<string>();

/** True once per attempt for as long as this tab is open, also across reloads. */
export function isFirstLateVisit(key: string, deadline: number): boolean {
  const visit = `${key}@${deadline}`;
  let visits = [...lateVisits];
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(LATE_VISITS_KEY) ?? '[]');
    if (Array.isArray(stored)) visits = [...visits, ...stored];
  } catch {
    // Blocked or broken: this page load still remembers.
  }
  if (visits.includes(visit)) return false;
  lateVisits.add(visit);
  try {
    sessionStorage.setItem(LATE_VISITS_KEY, JSON.stringify([...visits, visit]));
  } catch {
    // As above.
  }
  return true;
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
  /** The last write went through. */
  const isKept = useRef(false);
  /** Who has the attempt; null until this tab has taken it. */
  const [holder, setHolder] = useState<'here' | 'elsewhere' | 'ended' | null>(initial ? null : 'here');

  const store = (next: QuizDraft) => {
    draft.current = next;
    const isSaved = writeQuizDraft(key, next);
    isKept.current = isSaved;
    if (isSaved) isNew.current = false;
    return isSaved;
  };

  const claim = () => {
    if (!draft.current) return;
    const current = readQuizDraft(key) ?? (isNew.current ? draft.current : null);
    if (!current) return setHolder('ended');
    // Submitted before a reload, but the learner goes on: the attempt must still be submitted when the time is over.
    const claimed = { ...current, owner: TAB_ID, sent: current.sent && current.deadline <= Date.now() };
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
    save: (changes: Partial<Pick<QuizDraft, 'answers' | 'current' | 'flagged' | 'sent'>>) => {
      if (!isMine()) return false;
      if (draft.current && store({ ...draft.current, ...changes })) isStored.current = true;
      return true;
    },
    /** Whether the browser has the attempt as it is now. */
    isKept: () => isKept.current,
    wasSent: () => draft.current?.sent === true,
    /** The attempt is over, in every tab. */
    finish: () => {
      if (draft.current) removeQuizDraft(key);
      draft.current = null;
    },
  };
}
