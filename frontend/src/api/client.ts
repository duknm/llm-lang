// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm getCourseQuizzes, getCourseQuiz
// 2026-12-29: thêm itemErrors: lỗi của từng mục kèm vị trí, để bấm tới đúng mục
// 2026-12-29: kiểu trả về của createChapter và upsertLesson có id của mục mới, đúng như backend trả
// 2026-12-28: thêm importChapters; itemErrorMessages hiểu đường dẫn nhiều cấp (withItemPlace)
// 2026-12-28: itemErrorMessages phân biệt câu hỏi và bài đọc; saveQuiz trả 409 cho trang soạn bản cũ
// 2026-12-26: thêm API lưu lựa chọn dạng chữ
// 2026-12-25: thêm API vào khóa bằng mã mời, xem và đổi mã, xóa người học khỏi khóa
// 2026-12-24: thêm API từ của bài trong Ôn tập; getDueCards lọc theo bộ từ hoặc khóa
// 2026-12-24: localStorage đầy thì cũng giữ token trong tab; đăng xuất không bao giờ ném lỗi
// 2026-12-24: trình duyệt chặn localStorage thì giữ token trong bộ nhớ của tab
// 2026-12-24: export TOKEN_STORAGE_KEY; thêm isAccessLost
// 2026-12-23: request có timeout, ConnectionError cho lỗi mạng, báo request chờ lâu; 401 của token cũ không xóa phiên mới
// 2026-12-23: thêm API tiến độ lớp; getCourseLearners trả { total, learners }
// 2026-12-23: thêm API danh sách từ của bài; thêm itemErrorMessages (chuyển từ QuizEditor)
// 2026-12-23: saveQuiz và deleteQuiz trả 409 khi quiz được sửa ở nơi khác
// 2026-12-23: thêm API quiz; completeLesson có thể trả 409
// 2026-12-23: thêm API ngôn ngữ, bộ từ, thẻ ôn tập
// 2026-12-23: ghi chú lỗi 429 của register / login
// 2026-12-18: đổi khóa localStorage và sự kiện unauthorized sang tiền tố llm
// 2026-12-18: gỡ chế độ Mock (isMockMode, setApiMode, isP2Enabled) và mọi API bài tập, chạy thử, nộp bài, bảng xếp hạng, bình luận; chuyển ApiError từ mockEngine sang đây

/**
 * API client: sends HTTP requests with the JWT Bearer token to the ASP.NET Core API (`/api/*`)
 * and turns ProblemDetails error responses into `ApiError`.
 */
import type {
  AuthResponse,
  CourseDetail,
  CourseLearners,
  CourseQuiz,
  CourseQuizzes,
  CourseSummary,
  CourseWeakWords,
  DueCards,
  ImportChaptersInput,
  ImportChaptersResult,
  Language,
  LearnerAttemptDetail,
  LearnerProgress,
  LessonDetail,
  LessonReviewStatus,
  ManageDashboardStats,
  ManageLessonWords,
  ManageQuiz,
  Quiz,
  QuizAttemptResult,
  ReviewCard,
  ReviewCourse,
  StartWordListResult,
  SubmitQuizAnswer,
  SubmitReviewInput,
  UpsertChapterInput,
  UpsertCourseInput,
  UpsertLessonInput,
  UpsertQuizInput,
  User,
  UserProfileStats,
  UserRole,
  WordForm,
  WordList,
} from '@/types/api';

export class ApiError extends Error {
  status: number;
  detail?: string;
  errors?: Record<string, string[]>;

  constructor(status: number, title: string, detail?: string, errors?: Record<string, string[]>) {
    super(detail || title);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.errors = errors;
  }
}

/** No complete answer from the server: no network, blocked by the browser, or too slow. */
export class ConnectionError extends Error {
  isTimeout: boolean;

  constructor(isTimeout: boolean, isWrite: boolean) {
    super(
      isWrite
        ? 'Không nhận được phản hồi từ máy chủ nên chưa chắc thao tác đã được lưu. Hãy kiểm tra lại trước khi gửi lại.'
        : isTimeout
          ? 'Máy chủ không trả lời kịp. Vui lòng thử lại.'
          : 'Không kết nối được máy chủ. Vui lòng thử lại.'
    );
    this.name = 'ConnectionError';
    this.isTimeout = isTimeout;
  }
}

export const TOKEN_STORAGE_KEY = 'llm_access_token';

export const AUTH_UNAUTHORIZED_EVENT = 'llm:unauthorized';

export function isEndpointUnavailableError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}

/** What was loaded before may no longer be shown: it is gone, or this user may not see it any more. */
export function isAccessLost(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 403 || err.status === 404);
}

export function getUserErrorMessage(
  err: unknown,
  fallback: string,
  notReadyMessage?: string
): string {
  if (notReadyMessage && isEndpointUnavailableError(err)) {
    return notReadyMessage;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Says which item an error is about: "chapters[0].Lessons[2].Title" becomes "Chương 1, bài 3: ...". The API does not
 * always write the names of lists in the same case. `itemLabels` has the word for each list, e.g. { questions: 'Câu' };
 * a list without one is left out.
 */
export function withItemPlace(path: string, message: string, itemLabels: Record<string, string>): string {
  const places = [...path.matchAll(/(\w+)\[(\d+)\]/g)].flatMap(([, list, index]) => {
    const label = itemLabels[list.toLowerCase()];
    return label ? `${label} ${Number(index) + 1}` : [];
  });
  return places.length > 0 ? `${places.join(', ')}: ${message}` : message;
}

/** The errors of a request, each with the item it is about (see `withItemPlace`). */
export function itemErrorMessages(error: unknown, fallback: string, itemLabels: Record<string, string>): string[] {
  if (error instanceof ApiError && error.errors) {
    return Object.entries(error.errors).flatMap(([path, messages]) =>
      messages.map((message) => withItemPlace(path, message, itemLabels))
    );
  }
  return [getUserErrorMessage(error, fallback)];
}

export interface ItemError {
  /** The list in the request, in lower case, and the position in it from 0. Null when it is not about one item. */
  place: { list: string; index: number } | null;
  message: string;
}

/** The errors of a request with the outermost item each one is about, to lead the user to it. */
export function itemErrors(error: unknown, fallback: string): ItemError[] {
  if (error instanceof ApiError && error.errors) {
    return Object.entries(error.errors).flatMap(([path, messages]) => {
      const [, list, index] = path.match(/(\w+)\[(\d+)\]/) ?? [];
      const place = list ? { list: list.toLowerCase(), index: Number(index) } : null;
      return messages.map((message) => ({ place, message }));
    });
  }
  return [{ place: null, message: getUserErrorMessage(error, fallback) }];
}

/** Set only while the token could not be saved: localStorage is blocked or full. Gone when the page is reloaded. */
let memoryToken: string | null = null;

export function getStoredToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Never throws. Null ends the session. */
export function setStoredToken(token: string | null): void {
  memoryToken = token;
  if (token) {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      memoryToken = null;
      return;
    } catch {
      // Not saved. Go on and remove the old token, or a reload would bring the earlier session back.
    }
  }
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Blocked, so nothing was saved there either.
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/** Covers a sleeping API (about 1 minute to start) with room to spare. */
const REQUEST_TIMEOUT_MS = 120_000;
const SLOW_REQUEST_MS = 5_000;

let slowRequestCount = 0;
const slowRequestListeners = new Set<() => void>();

function changeSlowRequestCount(change: 1 | -1): void {
  slowRequestCount += change;
  slowRequestListeners.forEach((listener) => listener());
}

/** For useSyncExternalStore, together with `hasSlowRequest`. */
export function subscribeToSlowRequests(listener: () => void): () => void {
  slowRequestListeners.add(listener);
  return () => slowRequestListeners.delete(listener);
}

export function hasSlowRequest(): boolean {
  return slowRequestCount > 0;
}

/** The timeout covers the body too: a server can stall after sending the headers. */
async function fetchText(url: string, init: RequestInit, isWrite: boolean): Promise<{ res: Response; text: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let isSlow = false;
  const slowTimer = setTimeout(() => {
    isSlow = true;
    changeSlowRequestCount(1);
  }, SLOW_REQUEST_MS);

  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return { res, text: await res.text() };
  } catch {
    throw new ConnectionError(controller.signal.aborted, isWrite);
  } finally {
    clearTimeout(timeout);
    clearTimeout(slowTimer);
    if (isSlow) changeSlowRequestCount(-1);
  }
}

/**
 * Fetch wrapper:
 * - adds `Authorization: Bearer <accessToken>` when logged in;
 * - sends JSON;
 * - turns ASP.NET Core `ProblemDetails` errors (and non-JSON proxy errors) into `ApiError`;
 * - throws `ConnectionError` when there is no complete answer. Never sends a request again by itself.
 */
async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  // Logging in changes nothing on the server, so its message must not talk about saving.
  const isWrite = (init?.method ?? 'GET') !== 'GET' && path !== '/api/auth/login';
  const { res, text } = await fetchText(`${API_BASE}${path}`, { ...init, headers }, isWrite);

  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  let parseFailed = false;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // Proxies and development servers sometimes return plain text or HTML
      // instead of the API's normal ProblemDetails JSON response.
      parseFailed = true;
      data = null;
    }
  }

  const problem =
    data && typeof data === 'object' ? (data as Record<string, unknown>) : null;

  if (!res.ok) {
    if (
      res.status === 401 &&
      token &&
      // A late answer to a request sent with an old token must not end the session started since.
      token === getStoredToken() &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/register')
    ) {
      setStoredToken(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
      }
    }

    const title = typeof problem?.title === 'string' ? problem.title : `Lỗi HTTP ${res.status}`;
    const errors =
      problem?.errors && typeof problem.errors === 'object'
        ? (problem.errors as Record<string, string[]>)
        : undefined;
    const firstFieldError = errors
      ? Object.values(errors)
          .flat()
          .find((msg): msg is string => typeof msg === 'string' && msg.trim().length > 0)
      : undefined;
    const plainFallback =
      parseFailed && text.trim()
        ? text
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300)
        : undefined;

    const detail =
      (typeof problem?.detail === 'string' && problem.detail) ||
      (typeof problem?.message === 'string' && problem.message) ||
      firstFieldError ||
      plainFallback ||
      title;

    throw new ApiError(res.status, title, detail, errors);
  }

  if (!text) return undefined as T;
  if (parseFailed) {
    throw new ApiError(
      res.status,
      'Phản hồi API không hợp lệ',
      'Máy chủ trả dữ liệu không phải JSON (kiểm tra lại cấu hình proxy /api hoặc địa chỉ Backend).'
    );
  }
  return data as T;
}

export const apiClient = {
  /** May fail with ApiError 429 (per-IP limit), like `login`; the message is ready to show. */
  register(email: string, password: string, displayName: string): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    });
  },

  login(email: string, password: string): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  me(): Promise<User> {
    return requestJson<User>('/api/auth/me');
  },

  getCourses(): Promise<CourseSummary[]> {
    return requestJson<CourseSummary[]>('/api/courses');
  },

  getCourseBySlug(slug: string): Promise<CourseDetail> {
    return requestJson<CourseDetail>(`/api/courses/${encodeURIComponent(slug)}`);
  },

  getLesson(id: string): Promise<LessonDetail> {
    return requestJson<LessonDetail>(`/api/lessons/${encodeURIComponent(id)}`);
  },

  /** Only for lessons without a quiz: 409 while a quiz has not been passed. */
  completeLesson(id: string): Promise<{ completed: boolean }> {
    return requestJson<{ completed: boolean }>(`/api/lessons/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
    });
  },

  getLessonQuiz(lessonId: string): Promise<Quiz> {
    return requestJson<Quiz>(`/api/lessons/${encodeURIComponent(lessonId)}/quiz`);
  },

  /** 409 when the author changed the quiz after it was loaded. */
  submitQuiz(lessonId: string, answers: SubmitQuizAnswer[]): Promise<QuizAttemptResult> {
    return requestJson<QuizAttemptResult>(`/api/lessons/${encodeURIComponent(lessonId)}/quiz/attempts`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    });
  },

  enrollCourse(slug: string): Promise<{ enrolled: boolean }> {
    return requestJson<{ enrolled: boolean }>(`/api/courses/${encodeURIComponent(slug)}/enroll`, {
      method: 'POST',
    });
  },

  /**
   * 404 with one message for every code that does not work, 429 after too many tries (per account).
   * 405 from an API that is older than this page.
   */
  joinCourse(code: string): Promise<{ slug: string }> {
    return requestJson<{ slug: string }>('/api/courses/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  getMyProfile(): Promise<UserProfileStats> {
    return requestJson<UserProfileStats>('/api/users/me/profile');
  },

  /** 400 when the language has only one written form. Returns the user with all choices. */
  setWordForm(languageCode: string, form: WordForm): Promise<User> {
    return requestJson<User>(`/api/users/me/word-forms/${encodeURIComponent(languageCode)}`, {
      method: 'PUT',
      body: JSON.stringify({ form }),
    });
  },

  // Vocabulary and reviews. Day boundaries are the learner's local day (see `localDay`).
  getLanguages(): Promise<Language[]> {
    return requestJson<Language[]>('/api/languages');
  },

  getWordLists(dayEnd: Date): Promise<WordList[]> {
    const query = new URLSearchParams({ dueBefore: dayEnd.toISOString() });
    return requestJson<WordList[]>(`/api/word-lists?${query}`);
  },

  /** Creates new cards up to the daily limit; repeating it on the same day adds nothing more. */
  startWordList(id: string, dayStart: Date): Promise<StartWordListResult> {
    return requestJson<StartWordListResult>(`/api/word-lists/${encodeURIComponent(id)}/start`, {
      method: 'POST',
      body: JSON.stringify({ dayStart: dayStart.toISOString() }),
    });
  },

  /** 404 from an API older than this route. */
  getLessonReviews(lessonId: string, dayStart: Date): Promise<LessonReviewStatus> {
    const query = new URLSearchParams({ dayStart: dayStart.toISOString() });
    return requestJson<LessonReviewStatus>(`/api/lessons/${encodeURIComponent(lessonId)}/review-cards?${query}`);
  },

  /** Like `startWordList`, for the words of a lesson. 409 while the course has no language. */
  addLessonReviews(lessonId: string, dayStart: Date): Promise<LessonReviewStatus> {
    return requestJson<LessonReviewStatus>(`/api/lessons/${encodeURIComponent(lessonId)}/review-cards`, {
      method: 'POST',
      body: JSON.stringify({ dayStart: dayStart.toISOString() }),
    });
  },

  /** 404 from an API older than this route. */
  getReviewCourses(dayEnd: Date): Promise<ReviewCourse[]> {
    const query = new URLSearchParams({ dueBefore: dayEnd.toISOString() });
    return requestJson<ReviewCourse[]>(`/api/review-cards/courses?${query}`);
  },

  getDueCards(source: { wordListId: string } | { courseId: string }, dayEnd: Date): Promise<DueCards> {
    const query = new URLSearchParams({ dueBefore: dayEnd.toISOString(), ...source });
    return requestJson<DueCards>(`/api/review-cards/due?${query}`);
  },

  submitReview(cardId: string, input: SubmitReviewInput): Promise<ReviewCard> {
    return requestJson<ReviewCard>(`/api/review-cards/${encodeURIComponent(cardId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Content management (Author / Admin)
  getManageCourses(): Promise<CourseSummary[]> {
    return requestJson<CourseSummary[]>('/api/manage/courses');
  },

  getManageCourseDetail(courseId: string): Promise<CourseDetail> {
    return requestJson<CourseDetail>(`/api/manage/courses/${encodeURIComponent(courseId)}`);
  },

  createCourse(input: UpsertCourseInput): Promise<CourseSummary> {
    return requestJson<CourseSummary>('/api/manage/courses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCourse(id: string, input: UpsertCourseInput): Promise<CourseSummary> {
    return requestJson<CourseSummary>(`/api/manage/courses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteCourse(id: string): Promise<void> {
    return requestJson<void>(`/api/manage/courses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  togglePublishCourse(id: string): Promise<CourseSummary> {
    return requestJson<CourseSummary>(`/api/manage/courses/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
    });
  },

  /** 409 while the course is public. */
  getInviteCode(courseId: string): Promise<{ code: string }> {
    return requestJson<{ code: string }>(`/api/manage/courses/${encodeURIComponent(courseId)}/invite-code`);
  },

  /** The old code stops working at once. */
  changeInviteCode(courseId: string): Promise<{ code: string }> {
    return requestJson<{ code: string }>(`/api/manage/courses/${encodeURIComponent(courseId)}/invite-code`, {
      method: 'POST',
    });
  },

  createChapter(input: UpsertChapterInput): Promise<{ id: string }> {
    return requestJson<{ id: string }>('/api/manage/chapters', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  /**
   * Adds chapters at the end of the course: all of them, or none when anything is wrong. 409 when the course already has
   * a chapter with one of the titles. 404 also from an API older than this route.
   */
  importChapters(courseId: string, input: ImportChaptersInput): Promise<ImportChaptersResult> {
    return requestJson<ImportChaptersResult>(`/api/manage/courses/${encodeURIComponent(courseId)}/chapters/import`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateChapter(chapterId: string, input: UpsertChapterInput): Promise<void> {
    return requestJson<void>(`/api/manage/chapters/${encodeURIComponent(chapterId)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteChapter(chapterId: string): Promise<void> {
    return requestJson<void>(`/api/manage/chapters/${encodeURIComponent(chapterId)}`, {
      method: 'DELETE',
    });
  },

  /** The id of a new lesson, nothing when one was updated. */
  upsertLesson(lessonId: string | null, input: UpsertLessonInput): Promise<{ id: string } | undefined> {
    const path = lessonId ? `/api/manage/lessons/${encodeURIComponent(lessonId)}` : '/api/manage/lessons';
    return requestJson<{ id: string } | undefined>(path, {
      method: lessonId ? 'PUT' : 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteLesson(lessonId: string): Promise<void> {
    return requestJson<void>(`/api/manage/lessons/${encodeURIComponent(lessonId)}`, {
      method: 'DELETE',
    });
  },

  getManageLessonWords(lessonId: string): Promise<ManageLessonWords> {
    return requestJson<ManageLessonWords>(`/api/manage/lessons/${encodeURIComponent(lessonId)}/words`);
  },

  /** Replaces the whole list; words that are left out lose the learners' review cards. 409 when someone else saved it after it was loaded. */
  saveLessonWords(lessonId: string, input: ManageLessonWords): Promise<ManageLessonWords> {
    return requestJson<ManageLessonWords>(`/api/manage/lessons/${encodeURIComponent(lessonId)}/words`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  /** null when the lesson has no quiz yet (the API answers 404). */
  async getManageQuiz(lessonId: string): Promise<ManageQuiz | null> {
    try {
      return await requestJson<ManageQuiz>(`/api/manage/lessons/${encodeURIComponent(lessonId)}/quiz`);
    } catch (error) {
      if (isEndpointUnavailableError(error)) return null;
      throw error;
    }
  },

  /**
   * 409 when the quiz was created, changed or deleted by someone else after it was loaded, or has passages or a time
   * limit that the input does not mention.
   */
  saveQuiz(lessonId: string, input: UpsertQuizInput): Promise<ManageQuiz> {
    return requestJson<ManageQuiz>(`/api/manage/lessons/${encodeURIComponent(lessonId)}/quiz`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  /** Also deletes the learners' attempts; completed lessons stay completed. */
  deleteQuiz(lessonId: string): Promise<void> {
    return requestJson<void>(`/api/manage/lessons/${encodeURIComponent(lessonId)}/quiz`, {
      method: 'DELETE',
    });
  },

  // Class progress. 404 for someone who is not a learner of the course, and for an attempt that is not theirs.
  getCourseLearners(courseId: string): Promise<CourseLearners> {
    return requestJson<CourseLearners>(`/api/manage/courses/${encodeURIComponent(courseId)}/learners`);
  },

  /** Only ends the enrollment: progress, attempts and review cards stay. */
  removeLearner(courseId: string, userId: string): Promise<void> {
    return requestJson<void>(
      `/api/manage/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  getCourseWeakWords(courseId: string): Promise<CourseWeakWords> {
    return requestJson<CourseWeakWords>(`/api/manage/courses/${encodeURIComponent(courseId)}/weak-words`);
  },

  getCourseQuizzes(courseId: string): Promise<CourseQuizzes> {
    return requestJson<CourseQuizzes>(`/api/manage/courses/${encodeURIComponent(courseId)}/quizzes`);
  },

  /** 404 for a lesson without a quiz, or of another course. */
  getCourseQuiz(courseId: string, lessonId: string): Promise<CourseQuiz> {
    return requestJson<CourseQuiz>(
      `/api/manage/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(lessonId)}`
    );
  },

  getLearnerProgress(courseId: string, userId: string): Promise<LearnerProgress> {
    return requestJson<LearnerProgress>(
      `/api/manage/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(userId)}`
    );
  },

  getLearnerAttempt(courseId: string, userId: string, attemptId: string): Promise<LearnerAttemptDetail> {
    return requestJson<LearnerAttemptDetail>(
      `/api/manage/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(userId)}/attempts/${encodeURIComponent(attemptId)}`
    );
  },

  getManageStats(): Promise<ManageDashboardStats> {
    return requestJson<ManageDashboardStats>('/api/manage/stats');
  },

  // Admin role management
  getAdminUsers(): Promise<User[]> {
    return requestJson<User[]>('/api/admin/users');
  },

  updateUserRole(userId: string, role: UserRole): Promise<User> {
    return requestJson<User>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
  },
};
