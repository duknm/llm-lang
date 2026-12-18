/**
 * Lớp giao tiếp API trung tâm (API Client Layer) hỗ trợ song song 2 chế độ:
 * 1. Mock Mode (`VITE_USE_MOCK=true`): Chạy độc lập hoàn toàn trên trình duyệt bằng LocalStorage,
 *    phục vụ phát triển UI, kiểm thử tự động và demo dự phòng khi chưa bật Backend.
 * 2. Live Mode (`VITE_USE_MOCK=false`): Gửi HTTP request thật kèm JWT Bearer token tới ASP.NET Core API (`/api/*`).
 */
import { ApiError, mockApi } from '@/api/mockEngine';
import type {
  AiHintRequest,
  AiHintResponse,
  AuthResponse,
  CourseDetail,
  CourseLearnerProgress,
  CourseSummary,
  CreateSubmissionRequest,
  Difficulty,
  LeaderboardEntry,
  LessonDetail,
  ManageDashboardStats,
  ManageProblemDetail,
  PagedResult,
  ProblemComment,
  ProblemDetail,
  ProblemEditorialResponse,
  ProblemSummary,
  RunCodeRequest,
  RunCodeResponse,
  SubmissionCreatedResponse,
  SubmissionDetail,
  SubmissionSummary,
  UpsertChapterInput,
  UpsertCourseInput,
  UpsertLessonInput,
  UpsertProblemInput,
  User,
  UserProfileStats,
  UserRole,
  ValidateSolutionRequest,
  ValidateSolutionResponse,
} from '@/types/api';

const TOKEN_STORAGE_KEY = 'codeforge_access_token';
const MODE_STORAGE_KEY = 'codeforge_api_mode';
const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AUTH_UNAUTHORIZED_EVENT = 'codeforge:unauthorized';

export function isEndpointUnavailableError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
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

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function canSwitchApiMode(): boolean {
  return import.meta.env.DEV || import.meta.env.VITE_USE_MOCK === 'true';
}

export function isMockMode(): boolean {
  if (!canSwitchApiMode()) return false;
  const override = localStorage.getItem(MODE_STORAGE_KEY);
  if (override === 'mock') return true;
  if (override === 'live') return false;
  return import.meta.env.VITE_USE_MOCK !== 'false';
}

export function setApiMode(mode: 'mock' | 'live'): void {
  if (!canSwitchApiMode()) return;
  localStorage.setItem(MODE_STORAGE_KEY, mode);
}

/**
 * Kiểm tra cờ bật/tắt nhóm tính năng mở rộng P2 (F14 Thảo luận, F15 Editorial, F16 AI Hint).
 * - Ở chế độ Mock: mặc định bật (`true`), tắt bằng `VITE_ENABLE_P2=false`.
 * - Ở chế độ Live: mặc định tắt (`false`) vì Backend chưa triển khai P2, chỉ bật nếu đặt `VITE_ENABLE_P2=true`.
 */
export function isP2Enabled(): boolean {
  if (import.meta.env.VITE_ENABLE_P2 === 'false') return false;
  if (!isMockMode()) return import.meta.env.VITE_ENABLE_P2 === 'true';
  return true;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/**
 * Hàm wrapper quanh Fetch API:
 * - Tự động đính kèm header `Authorization: Bearer <accessToken>` nếu đã đăng nhập.
 * - Tự động thiết lập `Content-Type: application/json` (trừ khi gửi `FormData` upload file `.zip`).
 * - Chuyển đổi phản hồi lỗi chuẩn `ProblemDetails` của ASP.NET Core thành đối tượng `ApiError`.
 */
async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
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
  register(email: string, password: string, displayName: string): Promise<AuthResponse> {
    if (isMockMode()) return mockApi.register(email, password, displayName);
    return requestJson<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    });
  },

  login(email: string, password: string): Promise<AuthResponse> {
    if (isMockMode()) return mockApi.login(email, password);
    return requestJson<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  me(): Promise<User> {
    if (isMockMode()) return mockApi.me(getStoredToken());
    return requestJson<User>('/api/auth/me');
  },

  getCourses(): Promise<CourseSummary[]> {
    if (isMockMode()) return mockApi.getCourses(getStoredToken());
    return requestJson<CourseSummary[]>('/api/courses');
  },

  getCourseBySlug(slug: string): Promise<CourseDetail> {
    if (isMockMode()) return mockApi.getCourseBySlug(slug, getStoredToken());
    return requestJson<CourseDetail>(`/api/courses/${encodeURIComponent(slug)}`);
  },

  getLesson(id: string): Promise<LessonDetail> {
    if (isMockMode()) return mockApi.getLesson(id, getStoredToken());
    return requestJson<LessonDetail>(`/api/lessons/${encodeURIComponent(id)}`);
  },

  completeLesson(id: string): Promise<{ completed: boolean }> {
    if (isMockMode()) return mockApi.completeLesson(id, getStoredToken());
    return requestJson<{ completed: boolean }>(`/api/lessons/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
    });
  },

  getProblems(params: {
    difficulty?: Difficulty | '';
    tag?: string;
    course?: string;
    status?: 'all' | 'solved' | 'unsolved';
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<ProblemSummary>> {
    if (isMockMode()) return mockApi.getProblems(params, getStoredToken());
    const qs = new URLSearchParams();
    if (params.difficulty) qs.set('difficulty', params.difficulty);
    if (params.tag) qs.set('tag', params.tag);
    if (params.course) qs.set('course', params.course);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    return requestJson<PagedResult<ProblemSummary>>(`/api/problems?${qs.toString()}`);
  },

  getProblemByCode(code: string, lessonId?: string | null): Promise<ProblemDetail> {
    if (isMockMode()) return mockApi.getProblemByCode(code, getStoredToken(), lessonId);
    const validLessonId = lessonId && GUID_REGEX.test(lessonId) ? lessonId : null;
    const qs = validLessonId ? `?lessonId=${encodeURIComponent(validLessonId)}` : '';
    return requestJson<ProblemDetail>(`/api/problems/${encodeURIComponent(code)}${qs}`);
  },

  runCode(payload: RunCodeRequest): Promise<RunCodeResponse> {
    if (isMockMode()) return mockApi.runCode(payload, getStoredToken());
    return requestJson<RunCodeResponse>('/api/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createSubmission(payload: CreateSubmissionRequest): Promise<SubmissionCreatedResponse> {
    if (isMockMode()) return mockApi.createSubmission(payload, getStoredToken());
    return requestJson<SubmissionCreatedResponse>('/api/submissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSubmissionById(id: string): Promise<SubmissionDetail> {
    if (isMockMode()) return mockApi.getSubmissionById(id, getStoredToken());
    return requestJson<SubmissionDetail>(`/api/submissions/${encodeURIComponent(id)}`);
  },

  getSubmissions(params: {
    problem?: string;
    onlyMine?: boolean;
    userId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<SubmissionSummary>> {
    if (isMockMode()) return mockApi.getSubmissions(params, getStoredToken());
    const qs = new URLSearchParams();
    if (params.problem) qs.set('problem', params.problem);
    if (params.onlyMine) qs.set('onlyMine', 'true');
    else if (params.userId) qs.set('user', params.userId);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    return requestJson<PagedResult<SubmissionSummary>>(`/api/submissions?${qs.toString()}`);
  },

  getLeaderboard(page = 1, pageSize = 20): Promise<PagedResult<LeaderboardEntry>> {
    if (isMockMode()) return mockApi.getLeaderboard(page, pageSize);
    return requestJson<PagedResult<LeaderboardEntry>>(`/api/leaderboard?page=${page}&pageSize=${pageSize}`);
  },

  // Manage Content (F10)
  getManageCourses(): Promise<CourseSummary[]> {
    if (isMockMode()) return mockApi.getManageCourses(getStoredToken());
    return requestJson<CourseSummary[]>('/api/manage/courses');
  },

  getManageCourseDetail(courseId: string): Promise<CourseDetail> {
    if (isMockMode()) return mockApi.getManageCourseDetail(courseId, getStoredToken());
    return requestJson<CourseDetail>(`/api/manage/courses/${encodeURIComponent(courseId)}`);
  },

  createCourse(input: UpsertCourseInput): Promise<CourseSummary> {
    if (isMockMode()) return mockApi.createCourse(input, getStoredToken());
    return requestJson<CourseSummary>('/api/manage/courses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCourse(id: string, input: UpsertCourseInput): Promise<CourseSummary> {
    if (isMockMode()) return mockApi.updateCourse(id, input, getStoredToken());
    return requestJson<CourseSummary>(`/api/manage/courses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteCourse(id: string): Promise<void> {
    if (isMockMode()) return mockApi.deleteCourse(id, getStoredToken());
    return requestJson<void>(`/api/manage/courses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  togglePublishCourse(id: string): Promise<CourseSummary> {
    if (isMockMode()) return mockApi.togglePublishCourse(id, getStoredToken());
    return requestJson<CourseSummary>(`/api/manage/courses/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
    });
  },

  createChapter(input: UpsertChapterInput): Promise<void> {
    if (isMockMode()) return mockApi.createChapter(input, getStoredToken());
    return requestJson<void>('/api/manage/chapters', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateChapter(chapterId: string, input: UpsertChapterInput): Promise<void> {
    if (isMockMode()) return mockApi.updateChapter(chapterId, input, getStoredToken());
    return requestJson<void>(`/api/manage/chapters/${encodeURIComponent(chapterId)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteChapter(chapterId: string): Promise<void> {
    if (isMockMode()) return mockApi.deleteChapter(chapterId, getStoredToken());
    return requestJson<void>(`/api/manage/chapters/${encodeURIComponent(chapterId)}`, {
      method: 'DELETE',
    });
  },

  upsertLesson(lessonId: string | null, input: UpsertLessonInput): Promise<void> {
    if (isMockMode()) return mockApi.upsertLesson(lessonId, input, getStoredToken());
    const path = lessonId ? `/api/manage/lessons/${encodeURIComponent(lessonId)}` : '/api/manage/lessons';
    return requestJson<void>(path, {
      method: lessonId ? 'PUT' : 'POST',
      body: JSON.stringify({ ...input, problemId: input.problemId?.trim() || null }),
    });
  },

  deleteLesson(lessonId: string): Promise<void> {
    if (isMockMode()) return mockApi.deleteLesson(lessonId, getStoredToken());
    return requestJson<void>(`/api/manage/lessons/${encodeURIComponent(lessonId)}`, {
      method: 'DELETE',
    });
  },

  getManageProblems(): Promise<ManageProblemDetail[]> {
    if (isMockMode()) return mockApi.getManageProblems(getStoredToken());
    return requestJson<ManageProblemDetail[]>('/api/manage/problems');
  },

  upsertProblem(problemId: string | null, input: UpsertProblemInput): Promise<void> {
    if (isMockMode()) return mockApi.upsertProblem(problemId, input, getStoredToken());
    if (problemId) {
      return requestJson<void>(`/api/manage/problems/${encodeURIComponent(problemId)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      });
    }
    return requestJson<void>('/api/manage/problems', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteProblem(problemId: string): Promise<void> {
    if (isMockMode()) return mockApi.deleteProblem(problemId, getStoredToken());
    return requestJson<void>(`/api/manage/problems/${encodeURIComponent(problemId)}`, {
      method: 'DELETE',
    });
  },

  uploadTestsZip(problemId: string, file: File): Promise<{ importedCount: number }> {
    if (isMockMode()) return mockApi.uploadTestsZip(problemId, file, getStoredToken());
    const form = new FormData();
    form.append('file', file);
    return requestJson<{ importedCount: number }>(`/api/manage/problems/${encodeURIComponent(problemId)}/tests`, {
      method: 'POST',
      body: form,
    });
  },

  // Admin Role Management (F17)
  getAdminUsers(): Promise<User[]> {
    if (isMockMode()) return mockApi.getAdminUsers(getStoredToken());
    return requestJson<User[]>('/api/admin/users');
  },

  updateUserRole(userId: string, role: UserRole): Promise<User> {
    if (isMockMode()) return mockApi.updateUserRole(userId, role, getStoredToken());
    return requestJson<User>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
  },

  // P1 Endpoints: Profile (F13), Enroll & Course Learners (F19), Solution Validator (F18)
  getMyProfile(): Promise<UserProfileStats> {
    if (isMockMode()) return mockApi.getMyProfile(getStoredToken());
    return requestJson<UserProfileStats>('/api/users/me/profile');
  },

  enrollCourse(slug: string): Promise<{ enrolled: boolean }> {
    if (isMockMode()) return mockApi.enrollCourse(slug, getStoredToken());
    return requestJson<{ enrolled: boolean }>(`/api/courses/${encodeURIComponent(slug)}/enroll`, {
      method: 'POST',
    });
  },

  getCourseLearners(courseId: string): Promise<CourseLearnerProgress[]> {
    if (isMockMode()) return mockApi.getCourseLearners(courseId, getStoredToken());
    return requestJson<CourseLearnerProgress[]>(
      `/api/manage/courses/${encodeURIComponent(courseId)}/learners`
    );
  },

  validateProblemSolution(
    problemId: string,
    payload: ValidateSolutionRequest
  ): Promise<ValidateSolutionResponse> {
    if (isMockMode()) return mockApi.validateProblemSolution(problemId, payload, getStoredToken());
    return requestJson<ValidateSolutionResponse>(
      `/api/manage/problems/${encodeURIComponent(problemId)}/validate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  // P2 Endpoints: Discussion (F14), Editorial after AC (F15), AI Hint (F16)
  getProblemComments(code: string): Promise<ProblemComment[]> {
    if (isMockMode()) return mockApi.getProblemComments(code, getStoredToken());
    return requestJson<ProblemComment[]>(`/api/problems/${encodeURIComponent(code)}/comments`);
  },

  createProblemComment(code: string, content: string): Promise<ProblemComment> {
    if (isMockMode()) return mockApi.createProblemComment(code, content, getStoredToken());
    return requestJson<ProblemComment>(`/api/problems/${encodeURIComponent(code)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  deleteProblemComment(commentId: string): Promise<void> {
    if (isMockMode()) return mockApi.deleteProblemComment(commentId, getStoredToken());
    return requestJson<void>(`/api/comments/${encodeURIComponent(commentId)}`, {
      method: 'DELETE',
    });
  },

  getProblemEditorial(code: string): Promise<ProblemEditorialResponse> {
    if (isMockMode()) return mockApi.getProblemEditorial(code, getStoredToken());
    return requestJson<ProblemEditorialResponse>(
      `/api/problems/${encodeURIComponent(code)}/editorial`
    );
  },

  getProblemAiHint(code: string, payload: AiHintRequest): Promise<AiHintResponse> {
    if (isMockMode()) return mockApi.getProblemAiHint(code, payload, getStoredToken());
    return requestJson<AiHintResponse>(`/api/problems/${encodeURIComponent(code)}/ai-hint`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Thống kê tổng quan cho trang Quản lý (/manage):
   * Khi chạy Live API, nếu Backend chưa triển khai `/api/manage/stats` (trả 404),
   * tự động tổng hợp số liệu từ danh sách khóa học, bài tập và bài nộp hiện có.
   */
  async getManageStats(): Promise<ManageDashboardStats> {
    if (isMockMode()) return mockApi.getManageStats(getStoredToken());
    try {
      return await requestJson<ManageDashboardStats>('/api/manage/stats');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        const [courses, problems, subsPage] = await Promise.all([
          this.getManageCourses(),
          this.getManageProblems(),
          this.getSubmissions({ page: 1, pageSize: 100 }),
        ]);
        const verdictBreakdown: ManageDashboardStats['verdictBreakdown'] = {
          AC: 0,
          WA: 0,
          TLE: 0,
          MLE: 0,
          RE: 0,
          CE: 0,
          IE: 0,
        };
        const languageBreakdown: ManageDashboardStats['languageBreakdown'] = {
          c: 0,
          cpp: 0,
          python: 0,
          java: 0,
        };
        const doneSubs = subsPage.items.filter((s) => s.status === 'Done');
        for (const s of doneSubs) {
          if (s.verdict) verdictBreakdown[s.verdict] = (verdictBreakdown[s.verdict] || 0) + 1;
          languageBreakdown[s.language] = (languageBreakdown[s.language] || 0) + 1;
        }
        return {
          scope: 'all',
          totalUsers: 0,
          totalLearners: 0,
          totalAuthors: 0,
          publishedCourses: courses.filter((c) => c.status === 'Published').length,
          draftCourses: courses.filter((c) => c.status === 'Draft').length,
          totalLessons: courses.reduce((sum, c) => sum + c.lessonCount, 0),
          totalProblems: problems.length,
          totalTestCases: problems.reduce((sum, p) => sum + p.allTestCases.length, 0),
          totalSubmissions: doneSubs.length,
          acRatePercent:
            doneSubs.length > 0 ? Math.round((verdictBreakdown.AC / doneSubs.length) * 100) : 0,
          verdictBreakdown,
          languageBreakdown,
          problemStats: problems.map((p) => {
            const pSubs = doneSubs.filter((s) => s.problemId === p.id);
            const acCount = pSubs.filter((s) => s.verdict === 'AC').length;
            return {
              problemId: p.id,
              code: p.code,
              title: p.title,
              difficulty: p.difficulty,
              submissionCount: pSubs.length,
              acCount,
              acRatePercent: pSubs.length > 0 ? Math.round((acCount / pSubs.length) * 100) : 0,
            };
          }),
        };
      }
      throw err;
    }
  },
};
