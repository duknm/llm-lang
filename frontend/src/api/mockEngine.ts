/**
 * Bộ máy mô phỏng Backend & Online Judge (Stateful Mock Engine) lưu trạng thái trong `localStorage`:
 * - Kiểm tra phân quyền RBAC 3 vai trò (Learner / Author / Admin) và quyền sở hữu theo `OwnerId`.
 * - Mô phỏng hàng đợi chấm bài bất đồng bộ `Pending -> Judging -> Done` (~2.1 giây) để kiểm thử cơ chế polling 1s.
 * - Tính tiến độ bài học có bài tập dựa trên bài nộp đạt `AC`.
 * - Giải nén và đọc file `.zip` chứa các cặp `1.in` / `1.out` trực tiếp trên trình duyệt bằng `JSZip`.
 */
import JSZip from 'jszip';
import {
  createInitialMockDb,
  type MockDbState,
  type StoredSubmission,
  type StoredUser,
} from '@/api/seedData';
import type {
  AiHintRequest,
  AiHintResponse,
  AuthResponse,
  ChapterWithLessons,
  CourseDetail,
  CourseLearnerProgress,
  CourseSummary,
  CreateSubmissionRequest,
  Difficulty,
  LeaderboardEntry,
  LessonDetail,
  LinkedCourseLessonContext,
  ManageDashboardStats,
  ManageProblemDetail,
  PagedResult,
  ProblemComment,
  ProblemDetail,
  ProblemEditorialResponse,
  ProblemSummary,
  ProgrammingLanguage,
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
  Verdict,
} from '@/types/api';

const STORAGE_KEY = 'codeforge_mock_db_v1';
const TOKEN_PREFIX = 'mock-jwt-';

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

function loadDb(): MockDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as MockDbState;
    }
  } catch {
    // fallback to seed
  }
  const initial = createInitialMockDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: MockDbState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function resetMockDb(): void {
  const initial = createInitialMockDb();
  saveDb(initial);
}

function toPublicUser(u: StoredUser): User {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    createdAt: u.createdAt,
  };
}

function getCurrentUser(db: MockDbState, token?: string | null): StoredUser | null {
  if (!token || !token.startsWith(TOKEN_PREFIX)) return null;
  const userId = token.slice(TOKEN_PREFIX.length);
  return db.users.find((u) => u.id === userId) || null;
}

function requireUser(db: MockDbState, token?: string | null): StoredUser {
  const user = getCurrentUser(db, token);
  if (!user) {
    throw new ApiError(401, 'Chưa đăng nhập', 'Vui lòng đăng nhập để thực hiện thao tác này.');
  }
  return user;
}

function requireManageRole(db: MockDbState, token?: string | null): StoredUser {
  const user = requireUser(db, token);
  if (user.role !== 'Author' && user.role !== 'Admin') {
    throw new ApiError(403, 'Không đủ quyền', 'Chỉ Tác giả (Author) hoặc Quản trị (Admin) mới được phép truy cập.');
  }
  return user;
}

function canEditResource(user: StoredUser, ownerId: string): boolean {
  return user.role === 'Admin' || user.id === ownerId;
}

function syncSubmissionState(db: MockDbState): void {
  const now = Date.now();
  let mutated = false;
  for (const sub of db.submissions) {
    if (sub.status === 'Done') continue;
    if (now >= sub.doneAtMs) {
      sub.status = 'Done';
      sub.verdict = sub.pendingVerdict;
      sub.compileOutput = sub.pendingCompileOutput ?? null;
      sub.passedCount = sub.pendingResults.filter((r) => r.verdict === 'AC').length;
      sub.maxTimeMs = sub.pendingResults.reduce((m, r) => Math.max(m, r.timeMs), 0);
      sub.maxMemoryKb = sub.pendingResults.reduce((m, r) => Math.max(m, r.memoryKb), 0);
      mutated = true;
    } else if (now >= sub.judgingStartMs && sub.status === 'Pending') {
      sub.status = 'Judging';
      mutated = true;
    }
  }
  if (mutated) saveDb(db);
}

function isLessonCompletedForUser(db: MockDbState, userId: string | null, lessonId: string, problemId?: string | null): boolean {
  if (!userId) return false;
  if (problemId) {
    return db.submissions.some(
      (s) => s.userId === userId && s.problemId === problemId && s.status === 'Done' && s.verdict === 'AC'
    );
  }
  return db.lessonProgress.some((lp) => lp.userId === userId && lp.lessonId === lessonId);
}

function requireAccessibleLesson(db: MockDbState, lessonId: string, user: StoredUser) {
  const lesson = db.lessons.find((item) => item.id === lessonId);
  const chapter = db.chapters.find((item) => item.id === lesson?.chapterId);
  const course = db.courses.find((item) => item.id === chapter?.courseId);
  if (!lesson || !chapter || !course) {
    throw new ApiError(404, 'Không tìm thấy bài học', 'Bài học không tồn tại.');
  }

  const canEdit = canEditResource(user, course.ownerId);
  if (course.status !== 'Published' && !canEdit) {
    throw new ApiError(403, 'Không đủ quyền', 'Khóa học chứa bài học này chưa được xuất bản.');
  }

  const isEnrolled = (db.enrollments ?? []).some(
    (e) => e.userId === user.id && e.courseId === course.id
  );
  if (!canEdit && !isEnrolled) {
    throw new ApiError(
      403,
      'Chưa đăng ký khóa học',
      'Bạn cần đăng ký khóa học trước khi học bài này.'
    );
  }

  const flatLessons = db.chapters
    .filter((item) => item.courseId === course.id)
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .flatMap((item) =>
      db.lessons.filter((entry) => entry.chapterId === item.id).sort((a, b) => a.orderIndex - b.orderIndex)
    );
  const idx = flatLessons.findIndex((item) => item.id === lesson.id);
  if (course.sequentialLock && !canEdit) {
    const blockedBy = flatLessons.slice(0, idx).find(
      (item) => !isLessonCompletedForUser(db, user.id, item.id, item.problemId)
    );
    if (blockedBy) {
      throw new ApiError(
        403,
        'Bài học đang khóa tuần tự',
        `Bạn cần hoàn thành "${blockedBy.title}" trước khi mở bài học này.`
      );
    }
  }
  return { lesson, chapter, course, flatLessons, idx };
}

function buildCourseSummary(db: MockDbState, course: MockDbState['courses'][number], userId: string | null): CourseSummary {
  const owner = db.users.find((u) => u.id === course.ownerId);
  const chapters = db.chapters.filter((ch) => ch.courseId === course.id);
  const chIds = new Set(chapters.map((c) => c.id));
  const lessons = db.lessons.filter((l) => chIds.has(l.chapterId));
  const completed = userId
    ? lessons.filter((l) => isLessonCompletedForUser(db, userId, l.id, l.problemId)).length
    : 0;
  const progressPercent = lessons.length > 0 ? Math.round((completed / lessons.length) * 100) : 0;
  const enrollments = db.enrollments ?? [];
  const isEnrolled = userId ? enrollments.some((e) => e.userId === userId && e.courseId === course.id) : false;

  return {
    ...course,
    ownerName: owner?.displayName ?? 'Tác giả',
    chapterCount: chapters.length,
    lessonCount: lessons.length,
    completedLessons: completed,
    progressPercent,
    isEnrolled,
    sequentialLock: Boolean(course.sequentialLock),
  };
}

function analyzeSourceCode(
  language: ProgrammingLanguage,
  sourceCode: string
): { compileError?: string; forcedVerdict?: Verdict } {
  const trimmed = sourceCode.trim();
  if (!trimmed) {
    return { compileError: 'error: empty source file provided to compiler.' };
  }

  const directive = trimmed.match(/@verdict:(AC|WA|TLE|MLE|RE|CE)/i);
  if (directive) {
    const v = directive[1].toUpperCase() as Verdict;
    if (v === 'CE') {
      return {
        compileError:
          language === 'cpp' || language === 'c'
            ? `main.${language}:8:5: error: expected ';' before 'return'`
            : language === 'java'
            ? 'Main.java:6: error: reached end of file while parsing'
            : 'SyntaxError: invalid syntax (line 4)',
      };
    }
    return { forcedVerdict: v };
  }

  if ((language === 'cpp' || language === 'c') && !/int\s+main\s*\(/.test(trimmed)) {
    return {
      compileError:
        "usr/bin/ld: /usr/lib/gcc/x86_64-linux-gnu/14/../../../x86_64-linux-gnu/Scrt1.o: in function `_start': undefined reference to `main'\ncollect2: error: ld returned 1 exit status",
    };
  }
  if (language === 'java' && !/class\s+Main\b/.test(trimmed)) {
    return {
      compileError: 'Main.java:1: error: class Main is public, should be declared in a file named Main.java',
    };
  }
  if (/while\s*\(\s*(true|1)\s*\)/.test(trimmed) && !/break/.test(trimmed)) {
    return { forcedVerdict: 'TLE' };
  }
  if (/while\s+True\s*:/.test(trimmed) && !/break/.test(trimmed)) {
    return { forcedVerdict: 'TLE' };
  }
  if (/1\s*\/\s*0/.test(trimmed) || /raise\s+Exception/.test(trimmed)) {
    return { forcedVerdict: 'RE' };
  }
  if (/new\s+int\s*\[\s*\d{8,}\s*\]/.test(trimmed) || /vector<[^>]+>\s+\w+\(\s*\d{8,}/.test(trimmed)) {
    return { forcedVerdict: 'MLE' };
  }

  return {};
}

function computeReferenceOutput(problemCode: string | undefined, input: string): string | null {
  const tokens = input.trim().split(/\s+/).filter(Boolean);
  switch (problemCode?.toUpperCase()) {
    case 'HELLO':
      return 'Hello, CodeForge!';
    case 'SUM2': {
      if (tokens.length >= 2) {
        try {
          return (BigInt(tokens[0]) + BigInt(tokens[1])).toString();
        } catch {
          return null;
        }
      }
      return null;
    }
    case 'EVENODD': {
      if (tokens.length >= 1) {
        try {
          return BigInt(tokens[0]) % 2n === 0n ? 'EVEN' : 'ODD';
        } catch {
          return null;
        }
      }
      return null;
    }
    case 'MAXARR': {
      if (tokens.length >= 2) {
        try {
          const n = Number(tokens[0]);
          const nums = tokens.slice(1, 1 + n).map((x) => BigInt(x));
          if (nums.length > 0) {
            return nums.reduce((a, b) => (a > b ? a : b)).toString();
          }
        } catch {
          return null;
        }
      }
      return null;
    }
    case 'PRIME': {
      if (tokens.length >= 1) {
        try {
          const n = BigInt(tokens[0]);
          if (n < 2n) return 'NO';
          for (let i = 2n; i * i <= n; i++) {
            if (n % i === 0n) return 'NO';
          }
          return 'YES';
        } catch {
          return null;
        }
      }
      return null;
    }
    case 'PALIN': {
      const s = tokens[0] ?? '';
      return s === s.split('').reverse().join('') ? 'YES' : 'NO';
    }
    case 'TWOSUM': {
      if (tokens.length >= 3) {
        const n = Number(tokens[0]);
        const k = Number(tokens[1]);
        const arr = tokens.slice(2, 2 + n).map(Number);
        const freq = new Map<number, number>();
        let count = 0;
        for (const x of arr) {
          count += freq.get(k - x) ?? 0;
          freq.set(x, (freq.get(x) ?? 0) + 1);
        }
        return String(count);
      }
      return null;
    }
    default:
      return null;
  }
}

function baseMetricsForLang(lang: ProgrammingLanguage): { timeMs: number; memoryKb: number } {
  if (lang === 'cpp' || lang === 'c') return { timeMs: 14, memoryKb: 3480 };
  if (lang === 'python') return { timeMs: 42, memoryKb: 9320 };
  return { timeMs: 98, memoryKb: 34800 };
}

function delay(ms = 180): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const mockApi = {
  async register(email: string, password: string, displayName: string, _token?: string | null): Promise<AuthResponse> {
    await delay(250);
    const db = loadDb();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new ApiError(400, 'Dữ liệu không hợp lệ', 'Email không đúng định dạng.');
    }
    if (password.length < 6) {
      throw new ApiError(400, 'Dữ liệu không hợp lệ', 'Mật khẩu phải có tối thiểu 6 ký tự.');
    }
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new ApiError(409, 'Email đã tồn tại', 'Email này đã được đăng ký trong hệ thống.');
    }
    const newUser: StoredUser = {
      id: `u-${Date.now()}`,
      email: cleanEmail,
      displayName: displayName.trim() || cleanEmail.split('@')[0],
      role: 'Learner',
      createdAt: new Date().toISOString(),
      passwordPlain: password,
    };
    db.users.push(newUser);
    saveDb(db);
    return {
      accessToken: `${TOKEN_PREFIX}${newUser.id}`,
      user: toPublicUser(newUser),
    };
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    await delay(220);
    const db = loadDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || user.passwordPlain !== password) {
      throw new ApiError(401, 'Đăng nhập thất bại', 'Email hoặc mật khẩu không chính xác.');
    }
    return {
      accessToken: `${TOKEN_PREFIX}${user.id}`,
      user: toPublicUser(user),
    };
  },

  async me(token?: string | null): Promise<User> {
    await delay(80);
    const db = loadDb();
    const user = requireUser(db, token);
    return toPublicUser(user);
  },

  async getCourses(token?: string | null): Promise<CourseSummary[]> {
    await delay(150);
    const db = loadDb();
    syncSubmissionState(db);
    const user = getCurrentUser(db, token);
    return db.courses
      .filter((c) => c.status === 'Published')
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((c) => buildCourseSummary(db, c, user?.id ?? null));
  },

  async getCourseBySlug(slug: string, token?: string | null): Promise<CourseDetail> {
    await delay(150);
    const db = loadDb();
    syncSubmissionState(db);
    const user = getCurrentUser(db, token);
    const course = db.courses.find((c) => c.slug === slug);
    if (!course) {
      throw new ApiError(404, 'Không tìm thấy khóa học', 'Khóa học không tồn tại.');
    }
    if (course.status !== 'Published' && (!user || !canEditResource(user, course.ownerId))) {
      throw new ApiError(404, 'Không tìm thấy khóa học', 'Khóa học chưa được xuất bản.');
    }

    const summary = buildCourseSummary(db, course, user?.id ?? null);
    const bypassSequential = Boolean(user && canEditResource(user, course.ownerId));
    let previousCompleted = true;

    const chapters: ChapterWithLessons[] = db.chapters
      .filter((ch) => ch.courseId === course.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((ch) => {
        const lessons = db.lessons
          .filter((l) => l.chapterId === ch.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((l) => {
            const prob = l.problemId ? db.problems.find((p) => p.id === l.problemId) : null;
            const isCompleted = isLessonCompletedForUser(db, user?.id ?? null, l.id, l.problemId);
            const isLocked = Boolean(course.sequentialLock && !bypassSequential && !previousCompleted);
            previousCompleted &&= isCompleted;
            return {
              id: l.id,
              chapterId: l.chapterId,
              title: l.title,
              videoUrl: l.videoUrl,
              problemId: l.problemId,
              problemCode: prob?.code ?? null,
              problemTitle: prob?.title ?? null,
              orderIndex: l.orderIndex,
              isCompleted,
              isLocked,
            };
          });
        return {
          ...ch,
          lessons,
        };
      });

    return {
      ...summary,
      chapters,
    };
  },

  async getLesson(lessonId: string, token?: string | null): Promise<LessonDetail> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireUser(db, token);
    const { lesson, chapter, course, flatLessons, idx } = requireAccessibleLesson(db, lessonId, user);
    const prob = lesson.problemId ? db.problems.find((p) => p.id === lesson.problemId) : null;

    const prevLesson = idx > 0 ? flatLessons[idx - 1] : null;
    const nextLesson = idx >= 0 && idx < flatLessons.length - 1 ? flatLessons[idx + 1] : null;

    return {
      id: lesson.id,
      chapterId: lesson.chapterId,
      courseId: course.id,
      courseSlug: course.slug,
      courseTitle: course.title,
      chapterTitle: chapter.title,
      title: lesson.title,
      contentMarkdown: lesson.contentMarkdown,
      videoUrl: lesson.videoUrl,
      problemId: lesson.problemId,
      problemCode: prob?.code ?? null,
      problemTitle: prob?.title ?? null,
      orderIndex: lesson.orderIndex,
      isCompleted: isLessonCompletedForUser(db, user.id, lesson.id, lesson.problemId),
      lessonPosition: idx + 1,
      totalCourseLessons: flatLessons.length,
      prevLessonId: prevLesson?.id ?? null,
      prevLessonTitle: prevLesson?.title ?? null,
      nextLessonId: nextLesson?.id ?? null,
      nextLessonTitle: nextLesson?.title ?? null,
    };
  },

  async completeLesson(lessonId: string, token?: string | null): Promise<{ completed: boolean }> {
    await delay(150);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireUser(db, token);
    const { lesson } = requireAccessibleLesson(db, lessonId, user);
    const completed = isLessonCompletedForUser(db, user.id, lesson.id, lesson.problemId);
    if (lesson.problemId) {
      return { completed };
    }
    if (!completed) {
      db.lessonProgress.push({
        userId: user.id,
        lessonId,
        completedAt: new Date().toISOString(),
      });
      saveDb(db);
    }
    return { completed: true };
  },

  async getProblems(
    params: {
      difficulty?: Difficulty | '';
      tag?: string;
      course?: string;
      status?: 'all' | 'solved' | 'unsolved';
      search?: string;
      page?: number;
      pageSize?: number;
    },
    token?: string | null
  ): Promise<PagedResult<ProblemSummary>> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const user = getCurrentUser(db, token);
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 12;

    const courseByProblemId = new Map<string, { slug: string; title: string }>();
    const publishedCourses = db.courses
      .filter((c) => c.status === 'Published')
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex);
    for (const c of publishedCourses) {
      const chapters = db.chapters
        .filter((ch) => ch.courseId === c.id)
        .slice()
        .sort((a, b) => a.orderIndex - b.orderIndex);
      for (const ch of chapters) {
        const lessons = db.lessons
          .filter((l) => l.chapterId === ch.id && l.problemId)
          .slice()
          .sort((a, b) => a.orderIndex - b.orderIndex);
        for (const l of lessons) {
          if (l.problemId && !courseByProblemId.has(l.problemId)) {
            courseByProblemId.set(l.problemId, { slug: c.slug, title: c.title });
          }
        }
      }
    }

    let filtered = db.problems.filter((p) => p.isPublic);
    if (params.difficulty) {
      filtered = filtered.filter((p) => p.difficulty === params.difficulty);
    }
    if (params.tag) {
      filtered = filtered.filter((p) => p.tags.some((t) => t.toLowerCase() === params.tag!.toLowerCase()));
    }
    if (params.course) {
      const targetSlug = params.course.trim().toLowerCase();
      filtered = filtered.filter((p) => courseByProblemId.get(p.id)?.slug.toLowerCase() === targetSlug);
    }
    if (params.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (p) => p.code.toLowerCase().includes(q) || p.title.toLowerCase().includes(q)
      );
    }

    const mapped = filtered.map((p) => {
      const owner = db.users.find((u) => u.id === p.ownerId);
      const linkedCourse = courseByProblemId.get(p.id);
      const isSolved = user
        ? db.submissions.some(
            (s) => s.userId === user.id && s.problemId === p.id && s.status === 'Done' && s.verdict === 'AC'
          )
        : false;
      return {
        id: p.id,
        ownerId: p.ownerId,
        ownerName: owner?.displayName ?? 'Tác giả',
        code: p.code,
        title: p.title,
        difficulty: p.difficulty,
        timeLimitMs: p.timeLimitMs,
        memoryLimitKb: p.memoryLimitKb,
        tags: p.tags,
        isPublic: p.isPublic,
        isSolved,
        courseSlug: linkedCourse?.slug ?? null,
        courseTitle: linkedCourse?.title ?? null,
      };
    });

    const statusFiltered =
      params.status === 'solved'
        ? mapped.filter((p) => p.isSolved)
        : params.status === 'unsolved'
        ? mapped.filter((p) => !p.isSolved)
        : mapped;

    const total = statusFiltered.length;
    const items = statusFiltered.slice((page - 1) * pageSize, page * pageSize);

    return { items, total, page, pageSize };
  },

  async getProblemByCode(
    code: string,
    token?: string | null,
    preferredLessonId?: string | null
  ): Promise<ProblemDetail> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireUser(db, token);
    const prob = db.problems.find((p) => p.code.toUpperCase() === code.toUpperCase());
    if (!prob) {
      throw new ApiError(404, 'Không tìm thấy bài tập', `Mã bài tập "${code}" không tồn tại.`);
    }
    if (!prob.isPublic && (!user || !canEditResource(user, prob.ownerId))) {
      throw new ApiError(403, 'Bài tập chưa công khai', 'Bài tập đang ở trạng thái ẩn/nháp.');
    }

    const owner = db.users.find((u) => u.id === prob.ownerId);
    const sampleTestCases = db.testCases
      .filter((tc) => tc.problemId === prob.id && tc.isSample)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    const isSolved = user
      ? db.submissions.some(
          (s) => s.userId === user.id && s.problemId === prob.id && s.status === 'Done' && s.verdict === 'AC'
        )
      : false;

    // Resolve linked lesson context in a published course (or preferred lessonId from query string)
    let linkedLessonContext: LinkedCourseLessonContext | null = null;
    const candidateLessons = db.lessons.filter((l) => l.problemId === prob.id);
    const chosenLesson =
      (preferredLessonId ? candidateLessons.find((l) => l.id === preferredLessonId) : undefined) ||
      candidateLessons.find((l) => {
        const ch = db.chapters.find((c) => c.id === l.chapterId);
        const crs = ch ? db.courses.find((c) => c.id === ch.courseId) : undefined;
        return crs?.status === 'Published';
      });

    if (chosenLesson) {
      const ch = db.chapters.find((c) => c.id === chosenLesson.chapterId);
      const crs = ch ? db.courses.find((c) => c.id === ch.courseId) : undefined;
      if (crs && (crs.status === 'Published' || (user && canEditResource(user, crs.ownerId)))) {
        const orderedChapters = db.chapters
          .filter((c) => c.courseId === crs.id)
          .sort((a, b) => a.orderIndex - b.orderIndex);
        const flatLessons = orderedChapters.flatMap((c) =>
          db.lessons.filter((l) => l.chapterId === c.id).sort((a, b) => a.orderIndex - b.orderIndex)
        );
        const idx = flatLessons.findIndex((l) => l.id === chosenLesson.id);
        const prevL = idx > 0 ? flatLessons[idx - 1] : null;
        const nextL = idx >= 0 && idx < flatLessons.length - 1 ? flatLessons[idx + 1] : null;
        linkedLessonContext = {
          courseId: crs.id,
          courseSlug: crs.slug,
          courseTitle: crs.title,
          lessonId: chosenLesson.id,
          lessonTitle: chosenLesson.title,
          lessonPosition: idx + 1,
          totalCourseLessons: flatLessons.length,
          isLessonCompleted: isLessonCompletedForUser(
            db,
            user?.id ?? null,
            chosenLesson.id,
            chosenLesson.problemId
          ),
          prevLessonId: prevL?.id ?? null,
          prevLessonTitle: prevL?.title ?? null,
          nextLessonId: nextL?.id ?? null,
          nextLessonTitle: nextL?.title ?? null,
        };
      }
    }

    return {
      id: prob.id,
      ownerId: prob.ownerId,
      ownerName: owner?.displayName ?? 'Tác giả',
      code: prob.code,
      title: prob.title,
      statementMarkdown: prob.statementMarkdown,
      difficulty: prob.difficulty,
      timeLimitMs: prob.timeLimitMs,
      memoryLimitKb: prob.memoryLimitKb,
      tags: prob.tags,
      isPublic: prob.isPublic,
      isSolved,
      sampleTestCases,
      linkedLessonContext,
      hasEditorial: Boolean(prob.editorialMarkdown && prob.editorialMarkdown.trim()),
      commentCount: (db.comments ?? []).filter((c) => c.problemId === prob.id).length,
    };
  },

  async runCode(req: RunCodeRequest, token?: string | null): Promise<RunCodeResponse> {
    requireUser(loadDb(), token);
    await delay(650);
    const analysis = analyzeSourceCode(req.language, req.sourceCode);
    const base = baseMetricsForLang(req.language);

    if (analysis.compileError) {
      return {
        verdict: 'CE',
        stdout: '',
        stderr: '',
        compileOutput: analysis.compileError,
        timeMs: 0,
        memoryKb: 0,
      };
    }
    if (analysis.forcedVerdict === 'TLE') {
      return {
        verdict: 'TLE',
        stdout: '',
        stderr: 'Time Limit Exceeded (quá thời gian cho phép khi chạy thử).',
        timeMs: 1000,
        memoryKb: base.memoryKb,
      };
    }
    if (analysis.forcedVerdict === 'RE' || analysis.forcedVerdict === 'MLE') {
      return {
        verdict: 'RE',
        stdout: '',
        stderr:
          analysis.forcedVerdict === 'MLE'
            ? 'Memory Limit Exceeded (OOMKilled: vượt giới hạn 256 MB RAM).'
            : 'Runtime Error: Floating point exception / ZeroDivisionError.',
        timeMs: base.timeMs,
        memoryKb: analysis.forcedVerdict === 'MLE' ? 262144 : base.memoryKb,
      };
    }

    const literalPrint = req.sourceCode.match(/(?:cout\s*<<|print\s*\(|println\s*\()\s*["']([^"']+)["']/);
    const computed = computeReferenceOutput(req.problemCode, req.input);
    let stdout: string;
    if (analysis.forcedVerdict === 'WA') {
      stdout = 'WRONG_ANSWER_OUTPUT';
    } else if (literalPrint && (!req.input.trim() || req.problemCode?.toUpperCase() === 'HELLO')) {
      stdout = literalPrint[1].replace(/\\n/g, '');
    } else {
      stdout = computed ?? (literalPrint ? literalPrint[1].replace(/\\n/g, '') : req.input.trim() || '(Không có dữ liệu xuất ra)');
    }

    return {
      verdict: 'OK',
      stdout: stdout + '\n',
      stderr: '',
      compileOutput: null,
      timeMs: base.timeMs + Math.floor(Math.random() * 9),
      memoryKb: base.memoryKb + Math.floor(Math.random() * 120),
    };
  },

  async createSubmission(req: CreateSubmissionRequest, token?: string | null): Promise<SubmissionCreatedResponse> {
    await delay(180);
    const db = loadDb();
    const user = requireUser(db, token);
    const prob = db.problems.find((p) => p.id === req.problemId);
    if (!prob) {
      throw new ApiError(404, 'Không tìm thấy bài tập');
    }

    const allTests = db.testCases
      .filter((tc) => tc.problemId === prob.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    const analysis = analyzeSourceCode(req.language, req.sourceCode);
    const base = baseMetricsForLang(req.language);

    let overallVerdict: Verdict = 'AC';
    let pendingCompileOutput: string | null = null;
    const pendingResults: StoredSubmission['pendingResults'] = [];

    if (analysis.compileError) {
      overallVerdict = 'CE';
      pendingCompileOutput = analysis.compileError;
    } else {
      // Realistic overflow check on SUM2 if user used 32-bit int in C++/Java
      const has32BitOverflowOnSum2 =
        prob.code === 'SUM2' &&
        (((req.language === 'cpp' || req.language === 'c') && !/long\s+long|int64_t/.test(req.sourceCode)) ||
          (req.language === 'java' && !/\blong\b|BigInteger/.test(req.sourceCode)));

      // Naive O(N) loop check on PRIME
      const hasNaivePrimeLoop =
        prob.code === 'PRIME' &&
        !/\*\s*i|sqrt|\*\*\s*0\.5/.test(req.sourceCode) &&
        /for|while/.test(req.sourceCode);

      for (let i = 0; i < allTests.length; i++) {
        const tc = allTests[i];
        let v: Verdict = 'AC';
        let timeMs = base.timeMs + ((i * 7) % 19);
        let memoryKb = base.memoryKb + ((i * 64) % 320);

        if (analysis.forcedVerdict) {
          v = i === 0 && analysis.forcedVerdict === 'WA' && allTests.length > 1 ? 'AC' : analysis.forcedVerdict;
          if (v === 'TLE') timeMs = prob.timeLimitMs;
          if (v === 'MLE') memoryKb = prob.memoryLimitKb;
        } else if (has32BitOverflowOnSum2 && !tc.isSample && tc.input.length > 10) {
          v = 'WA';
        } else if (hasNaivePrimeLoop && tc.input.length >= 8) {
          v = 'TLE';
          timeMs = prob.timeLimitMs;
        } else if (prob.code === 'HELLO' && !req.sourceCode.includes('Hello, CodeForge!')) {
          v = 'WA';
        }

        if (overallVerdict === 'AC' && v !== 'AC') {
          overallVerdict = v;
        }
        pendingResults.push({
          id: `sr-${Date.now()}-${i}`,
          testCaseId: tc.id,
          orderIndex: tc.orderIndex,
          isSample: tc.isSample,
          verdict: v,
          timeMs,
          memoryKb,
        });
      }
    }

    const now = Date.now();
    const newSub: StoredSubmission = {
      id: `sub-${now}`,
      userId: user.id,
      problemId: prob.id,
      language: req.language,
      sourceCode: req.sourceCode,
      status: 'Pending',
      verdict: null,
      passedCount: 0,
      totalCount: allTests.length,
      maxTimeMs: 0,
      maxMemoryKb: 0,
      compileOutput: null,
      createdAt: new Date(now).toISOString(),
      judgingStartMs: now + 650,
      doneAtMs: now + 2150,
      pendingResults,
      pendingCompileOutput,
      pendingVerdict: overallVerdict,
    };

    db.submissions.unshift(newSub);
    saveDb(db);

    return {
      id: newSub.id,
      status: 'Pending',
    };
  },

  async getSubmissionById(id: string, token?: string | null): Promise<SubmissionDetail> {
    await delay(90);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireUser(db, token);
    const sub = db.submissions.find((s) => s.id === id);
    if (!sub) {
      throw new ApiError(404, 'Không tìm thấy bài nộp');
    }
    const prob = db.problems.find((p) => p.id === sub.problemId)!;
    const submitter = db.users.find((u) => u.id === sub.userId);
    const allowed =
      user.id === sub.userId || user.role === 'Admin' || (user.role === 'Author' && prob.ownerId === user.id);

    if (!allowed) {
      throw new ApiError(
        403,
        'Không được xem mã nguồn của người khác',
        'Chỉ chủ bài nộp, tác giả bài tập hoặc Quản trị viên mới được xem chi tiết bài nộp này.'
      );
    }

    return {
      id: sub.id,
      userId: sub.userId,
      userDisplayName: submitter?.displayName ?? 'Người học',
      problemId: sub.problemId,
      problemCode: prob.code,
      problemTitle: prob.title,
      language: sub.language,
      status: sub.status,
      verdict: sub.verdict,
      passedCount: sub.passedCount,
      totalCount: sub.totalCount,
      maxTimeMs: sub.maxTimeMs,
      maxMemoryKb: sub.maxMemoryKb,
      createdAt: sub.createdAt,
      canViewDetail: true,
      sourceCode: sub.sourceCode,
      compileOutput: sub.status === 'Done' ? sub.compileOutput : null,
      testResults:
        sub.status === 'Done'
          ? sub.pendingResults.map((r) => ({ ...r, submissionId: sub.id }))
          : [],
    };
  },

  async getSubmissions(
    params: { problem?: string; onlyMine?: boolean; userId?: string; page?: number; pageSize?: number },
    token?: string | null
  ): Promise<PagedResult<SubmissionSummary>> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireUser(db, token);
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 15;

    let list = [...db.submissions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    if (params.onlyMine) {
      list = list.filter((s) => s.userId === user.id);
    } else if (params.userId) {
      list = list.filter((s) => s.userId === params.userId);
    }
    if (params.problem?.trim()) {
      const q = params.problem.trim().toUpperCase();
      list = list.filter((s) => {
        const p = db.problems.find((x) => x.id === s.problemId);
        return p?.code.toUpperCase().includes(q);
      });
    }

    const total = list.length;
    const items: SubmissionSummary[] = list.slice((page - 1) * pageSize, page * pageSize).map((s) => {
      const prob = db.problems.find((p) => p.id === s.problemId)!;
      const submitter = db.users.find((u) => u.id === s.userId);
      const canViewDetail =
        user.id === s.userId || user.role === 'Admin' || (user.role === 'Author' && prob?.ownerId === user.id);
      return {
        id: s.id,
        userId: s.userId,
        userDisplayName: submitter?.displayName ?? 'Người học',
        problemId: s.problemId,
        problemCode: prob?.code ?? 'N/A',
        problemTitle: prob?.title ?? 'Bài tập',
        language: s.language,
        status: s.status,
        verdict: s.verdict,
        passedCount: s.passedCount,
        totalCount: s.totalCount,
        maxTimeMs: s.maxTimeMs,
        maxMemoryKb: s.maxMemoryKb,
        createdAt: s.createdAt,
        canViewDetail,
      };
    });

    return { items, total, page, pageSize };
  },

  async getLeaderboard(page = 1, pageSize = 20): Promise<PagedResult<LeaderboardEntry>> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);

    const stats = db.users.map((u) => {
      const userSubs = db.submissions.filter((s) => s.userId === u.id && s.status === 'Done');
      const acByProblem = new Map<string, string>();
      for (const s of userSubs) {
        if (s.verdict === 'AC') {
          const prev = acByProblem.get(s.problemId);
          if (!prev || new Date(s.createdAt).getTime() < new Date(prev).getTime()) {
            acByProblem.set(s.problemId, s.createdAt);
          }
        }
      }
      let lastAcAt = '';
      for (const ts of acByProblem.values()) {
        if (!lastAcAt || new Date(ts).getTime() > new Date(lastAcAt).getTime()) {
          lastAcAt = ts;
        }
      }
      return {
        userId: u.id,
        displayName: u.displayName,
        role: u.role,
        solvedCount: acByProblem.size,
        totalSubmissions: userSubs.length,
        lastAcAt: lastAcAt || u.createdAt,
      };
    });

    const ranked = stats
      .filter((s) => s.solvedCount > 0 || s.totalSubmissions > 0)
      .sort((a, b) => {
        if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
        return new Date(a.lastAcAt).getTime() - new Date(b.lastAcAt).getTime();
      })
      .map((item, index) => ({
        rank: index + 1,
        ...item,
      }));

    return {
      items: ranked.slice((page - 1) * pageSize, page * pageSize),
      total: ranked.length,
      page,
      pageSize,
    };
  },

  // ==================== MANAGE (F10) ====================
  async getManageCourses(token?: string | null): Promise<CourseSummary[]> {
    await delay(140);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const list =
      user.role === 'Admin' ? db.courses : db.courses.filter((c) => c.ownerId === user.id);
    return list
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((c) => buildCourseSummary(db, c, user.id));
  },

  async getManageCourseDetail(courseId: string, token?: string | null): Promise<CourseDetail> {
    await delay(120);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const course = db.courses.find((c) => c.id === courseId);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!canEditResource(user, course.ownerId)) {
      throw new ApiError(403, 'Không có quyền chỉnh sửa khóa học của người khác');
    }
    return this.getCourseBySlug(course.slug, token);
  },

  async createCourse(input: UpsertCourseInput, token?: string | null): Promise<CourseSummary> {
    await delay(180);
    const db = loadDb();
    const user = requireManageRole(db, token);
    if (db.courses.some((c) => c.slug === input.slug)) {
      throw new ApiError(409, 'Slug đã tồn tại', `Đường dẫn "${input.slug}" đã được dùng bởi khóa học khác.`);
    }
    const created = {
      id: `c-${Date.now()}`,
      ownerId: user.id,
      slug: input.slug,
      title: input.title,
      description: input.description,
      level: input.level,
      thumbnailUrl: input.thumbnailUrl ?? null,
      status: 'Draft' as const,
      orderIndex: input.orderIndex,
      sequentialLock: Boolean(input.sequentialLock),
    };
    db.courses.push(created);
    saveDb(db);
    return buildCourseSummary(db, created, user.id);
  },

  async updateCourse(id: string, input: UpsertCourseInput, token?: string | null): Promise<CourseSummary> {
    await delay(180);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const course = db.courses.find((c) => c.id === id);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!canEditResource(user, course.ownerId)) {
      throw new ApiError(403, 'Không đủ quyền', 'Bạn chỉ được sửa khóa học do mình tạo.');
    }
    if (db.courses.some((c) => c.slug === input.slug && c.id !== id)) {
      throw new ApiError(409, 'Slug bị trùng');
    }
    Object.assign(course, input);
    saveDb(db);
    return buildCourseSummary(db, course, user.id);
  },

  async deleteCourse(id: string, token?: string | null): Promise<void> {
    await delay(160);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const course = db.courses.find((c) => c.id === id);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!canEditResource(user, course.ownerId)) {
      throw new ApiError(403, 'Không đủ quyền');
    }
    const chIds = new Set(db.chapters.filter((ch) => ch.courseId === id).map((ch) => ch.id));
    db.lessons = db.lessons.filter((l) => !chIds.has(l.chapterId));
    db.chapters = db.chapters.filter((ch) => ch.courseId !== id);
    db.courses = db.courses.filter((c) => c.id !== id);
    saveDb(db);
  },

  async togglePublishCourse(id: string, token?: string | null): Promise<CourseSummary> {
    await delay(150);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const course = db.courses.find((c) => c.id === id);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!canEditResource(user, course.ownerId)) {
      throw new ApiError(403, 'Không đủ quyền');
    }
    course.status = course.status === 'Published' ? 'Draft' : 'Published';
    saveDb(db);
    return buildCourseSummary(db, course, user.id);
  },

  async createChapter(input: UpsertChapterInput, token?: string | null): Promise<void> {
    await delay(140);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const course = db.courses.find((c) => c.id === input.courseId);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!canEditResource(user, course.ownerId)) throw new ApiError(403, 'Không đủ quyền');
    db.chapters.push({
      id: `ch-${Date.now()}`,
      courseId: input.courseId,
      title: input.title,
      orderIndex: input.orderIndex,
    });
    saveDb(db);
  },

  async updateChapter(chapterId: string, input: UpsertChapterInput, token?: string | null): Promise<void> {
    await delay(140);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const chapter = db.chapters.find((c) => c.id === chapterId);
    if (!chapter) throw new ApiError(404, 'Không tìm thấy chương');
    const course = db.courses.find((c) => c.id === chapter.courseId);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!canEditResource(user, course.ownerId)) throw new ApiError(403, 'Không đủ quyền');
    if (input.courseId !== course.id) throw new ApiError(400, 'Chương không thuộc khóa học này');
    const title = input.title.trim();
    if (!title || !Number.isInteger(input.orderIndex) || input.orderIndex < 1) {
      throw new ApiError(400, 'Nhập tên chương và thứ tự là số nguyên dương');
    }
    chapter.title = title;
    chapter.orderIndex = input.orderIndex;
    saveDb(db);
  },

  async deleteChapter(chapterId: string, token?: string | null): Promise<void> {
    await delay(140);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const ch = db.chapters.find((c) => c.id === chapterId);
    if (!ch) throw new ApiError(404, 'Không tìm thấy chương');
    const course = db.courses.find((c) => c.id === ch.courseId)!;
    if (!canEditResource(user, course.ownerId)) throw new ApiError(403, 'Không đủ quyền');
    db.lessons = db.lessons.filter((l) => l.chapterId !== chapterId);
    db.chapters = db.chapters.filter((c) => c.id !== chapterId);
    saveDb(db);
  },

  async upsertLesson(lessonId: string | null, input: UpsertLessonInput, token?: string | null): Promise<void> {
    await delay(160);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const ch = db.chapters.find((c) => c.id === input.chapterId);
    if (!ch) throw new ApiError(404, 'Không tìm thấy chương học');
    const course = db.courses.find((c) => c.id === ch.courseId)!;
    if (!canEditResource(user, course.ownerId)) throw new ApiError(403, 'Không đủ quyền');

    if (lessonId) {
      const existing = db.lessons.find((l) => l.id === lessonId);
      if (!existing) throw new ApiError(404, 'Không tìm thấy bài học');
      Object.assign(existing, {
        chapterId: input.chapterId,
        title: input.title,
        contentMarkdown: input.contentMarkdown,
        videoUrl: input.videoUrl || null,
        problemId: input.problemId || null,
        orderIndex: input.orderIndex,
      });
    } else {
      db.lessons.push({
        id: `l-${Date.now()}`,
        chapterId: input.chapterId,
        title: input.title,
        contentMarkdown: input.contentMarkdown,
        videoUrl: input.videoUrl || null,
        problemId: input.problemId || null,
        orderIndex: input.orderIndex,
      });
    }
    saveDb(db);
  },

  async deleteLesson(lessonId: string, token?: string | null): Promise<void> {
    await delay(140);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const lesson = db.lessons.find((l) => l.id === lessonId);
    if (!lesson) throw new ApiError(404, 'Không tìm thấy bài học');
    const ch = db.chapters.find((c) => c.id === lesson.chapterId)!;
    const course = db.courses.find((c) => c.id === ch.courseId)!;
    if (!canEditResource(user, course.ownerId)) throw new ApiError(403, 'Không đủ quyền');
    db.lessons = db.lessons.filter((l) => l.id !== lessonId);
    saveDb(db);
  },

  async getManageProblems(token?: string | null): Promise<ManageProblemDetail[]> {
    await delay(150);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const list =
      user.role === 'Admin' ? db.problems : db.problems.filter((p) => p.ownerId === user.id);

    return list.map((p) => {
      const owner = db.users.find((u) => u.id === p.ownerId);
      const allTestCases = db.testCases
        .filter((tc) => tc.problemId === p.id)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      return {
        ...p,
        ownerName: owner?.displayName ?? 'Tác giả',
        editorialMarkdown: p.editorialMarkdown ?? '',
        isSolved: false,
        sampleTestCases: allTestCases.filter((tc) => tc.isSample),
        allTestCases,
      };
    });
  },

  async upsertProblem(problemId: string | null, input: UpsertProblemInput, token?: string | null): Promise<void> {
    await delay(180);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const normCode = input.code.trim().toUpperCase();
    if (!normCode) throw new ApiError(400, 'Mã bài tập không được để trống');

    if (db.problems.some((p) => p.code.toUpperCase() === normCode && p.id !== problemId)) {
      throw new ApiError(409, 'Mã bài tập bị trùng', `Mã "${normCode}" đã tồn tại.`);
    }

    let targetId = problemId;
    if (problemId) {
      const existing = db.problems.find((p) => p.id === problemId);
      if (!existing) throw new ApiError(404, 'Không tìm thấy bài tập');
      if (!canEditResource(user, existing.ownerId)) {
        throw new ApiError(403, 'Bạn chỉ được sửa bài tập của chính mình.');
      }
      Object.assign(existing, {
        code: normCode,
        title: input.title,
        statementMarkdown: input.statementMarkdown,
        editorialMarkdown: input.editorialMarkdown ?? existing.editorialMarkdown ?? null,
        difficulty: input.difficulty,
        timeLimitMs: input.timeLimitMs,
        memoryLimitKb: input.memoryLimitKb,
        tags: input.tags,
        isPublic: input.isPublic,
      });
    } else {
      targetId = `p-${Date.now()}`;
      db.problems.push({
        id: targetId,
        ownerId: user.id,
        code: normCode,
        title: input.title,
        statementMarkdown: input.statementMarkdown,
        editorialMarkdown: input.editorialMarkdown ?? null,
        difficulty: input.difficulty,
        timeLimitMs: input.timeLimitMs,
        memoryLimitKb: input.memoryLimitKb,
        tags: input.tags,
        isPublic: input.isPublic,
      });
    }

    if (input.testCases && targetId) {
      db.testCases = db.testCases.filter((tc) => tc.problemId !== targetId);
      input.testCases.forEach((tc, idx) => {
        db.testCases.push({
          id: `tc-${Date.now()}-${idx}`,
          problemId: targetId!,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          isSample: tc.isSample,
          orderIndex: idx + 1,
        });
      });
    }

    saveDb(db);
  },

  async deleteProblem(problemId: string, token?: string | null): Promise<void> {
    await delay(150);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const prob = db.problems.find((p) => p.id === problemId);
    if (!prob) throw new ApiError(404, 'Không tìm thấy bài tập');
    if (!canEditResource(user, prob.ownerId)) throw new ApiError(403, 'Không đủ quyền');
    db.testCases = db.testCases.filter((tc) => tc.problemId !== problemId);
    db.lessons.forEach((l) => {
      if (l.problemId === problemId) l.problemId = null;
    });
    db.problems = db.problems.filter((p) => p.id !== problemId);
    saveDb(db);
  },

  async uploadTestsZip(problemId: string, file: File, token?: string | null): Promise<{ importedCount: number }> {
    const db = loadDb();
    const user = requireManageRole(db, token);
    const prob = db.problems.find((p) => p.id === problemId);
    if (!prob) throw new ApiError(404, 'Không tìm thấy bài tập');
    if (!canEditResource(user, prob.ownerId)) throw new ApiError(403, 'Không đủ quyền');

    const zip = await JSZip.loadAsync(file);
    const inFiles = new Map<string, string>();
    const outFiles = new Map<string, string>();

    const entries = Object.entries(zip.files);
    for (const [path, entry] of entries) {
      if (entry.dir) continue;
      const baseName = path.split('/').pop() ?? path;
      if (baseName.endsWith('.in')) {
        const key = baseName.slice(0, -3);
        inFiles.set(key, (await entry.async('string')).replace(/\r\n/g, '\n').trimEnd());
      } else if (baseName.endsWith('.out') || baseName.endsWith('.ans')) {
        const key = baseName.replace(/\.(out|ans)$/, '');
        outFiles.set(key, (await entry.async('string')).replace(/\r\n/g, '\n').trimEnd());
      }
    }

    const keys = Array.from(inFiles.keys())
      .filter((k) => outFiles.has(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (keys.length === 0) {
      throw new ApiError(
        400,
        'File .zip không đúng chuẩn',
        'Không tìm thấy cặp file trùng tên dạng 1.in / 1.out trong gói nén.'
      );
    }

    db.testCases = db.testCases.filter((tc) => tc.problemId !== problemId);
    keys.forEach((k, idx) => {
      db.testCases.push({
        id: `tc-zip-${Date.now()}-${idx}`,
        problemId,
        input: inFiles.get(k) ?? '',
        expectedOutput: outFiles.get(k) ?? '',
        isSample: idx === 0,
        orderIndex: idx + 1,
      });
    });
    saveDb(db);
    return { importedCount: keys.length };
  },

  // ==================== ADMIN USERS (F17) ====================
  async getAdminUsers(token?: string | null): Promise<User[]> {
    await delay(130);
    const db = loadDb();
    const user = requireUser(db, token);
    if (user.role !== 'Admin') {
      throw new ApiError(403, 'Chỉ Quản trị viên (Admin) mới được quản lý phân quyền.');
    }
    return db.users.map(toPublicUser);
  },

  async updateUserRole(targetUserId: string, role: UserRole, token?: string | null): Promise<User> {
    await delay(160);
    const db = loadDb();
    const admin = requireUser(db, token);
    if (admin.role !== 'Admin') {
      throw new ApiError(403, 'Chỉ Quản trị viên (Admin) mới được cấp/thu quyền Author.');
    }
    const target = db.users.find((u) => u.id === targetUserId);
    if (!target) throw new ApiError(404, 'Không tìm thấy người dùng');
    if (target.id === admin.id && role !== 'Admin') {
      throw new ApiError(400, 'Không thể tự hạ quyền Admin của chính mình.');
    }
    target.role = role;
    saveDb(db);
    return toPublicUser(target);
  },

  // ==================== P1: PROFILE (F13), ENROLL (F19), VALIDATE (F18) ====================
  async getMyProfile(token?: string | null): Promise<UserProfileStats> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireUser(db, token);

    const userSubs = db.submissions.filter((s) => s.userId === user.id && s.status === 'Done');
    const languageCounts: Record<ProgrammingLanguage, number> = {
      c: 0,
      cpp: 0,
      python: 0,
      java: 0,
    };
    const acMap = new Map<string, string>();

    for (const s of userSubs) {
      languageCounts[s.language] = (languageCounts[s.language] || 0) + 1;
      if (s.verdict === 'AC') {
        const prev = acMap.get(s.problemId);
        if (!prev || new Date(s.createdAt).getTime() < new Date(prev).getTime()) {
          acMap.set(s.problemId, s.createdAt);
        }
      }
    }

    let favoriteLanguage: ProgrammingLanguage | null = null;
    let maxLangCount = 0;
    (Object.keys(languageCounts) as ProgrammingLanguage[]).forEach((lang) => {
      if (languageCounts[lang] > maxLangCount) {
        maxLangCount = languageCounts[lang];
        favoriteLanguage = lang;
      }
    });

    const solvedProblems = Array.from(acMap.entries())
      .map(([problemId, solvedAt]) => {
        const p = db.problems.find((x) => x.id === problemId);
        if (!p) return null;
        return {
          id: p.id,
          code: p.code,
          title: p.title,
          difficulty: p.difficulty,
          solvedAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const enrollments = db.enrollments ?? [];
    const enrolledIds = new Set(
      enrollments.filter((e) => e.userId === user.id).map((e) => e.courseId)
    );
    const enrolledCourses = db.courses
      .filter((c) => c.status === 'Published' && (enrolledIds.has(c.id) || buildCourseSummary(db, c, user.id).completedLessons > 0))
      .map((c) => buildCourseSummary(db, c, user.id));

    return {
      user: toPublicUser(user),
      solvedCount: solvedProblems.length,
      totalSubmissions: userSubs.length,
      acSubmissionsCount: userSubs.filter((s) => s.verdict === 'AC').length,
      favoriteLanguage,
      languageCounts,
      solvedProblems,
      enrolledCourses,
    };
  },

  async enrollCourse(slug: string, token?: string | null): Promise<{ enrolled: boolean }> {
    await delay(150);
    const db = loadDb();
    const user = requireUser(db, token);
    const course = db.courses.find((c) => c.slug === slug);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!db.enrollments) db.enrollments = [];
    if (!db.enrollments.some((e) => e.userId === user.id && e.courseId === course.id)) {
      db.enrollments.push({
        userId: user.id,
        courseId: course.id,
        enrolledAt: new Date().toISOString(),
      });
      saveDb(db);
    }
    return { enrolled: true };
  },

  async getCourseLearners(courseId: string, token?: string | null): Promise<CourseLearnerProgress[]> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const actor = requireManageRole(db, token);
    const course = db.courses.find((c) => c.id === courseId);
    if (!course) throw new ApiError(404, 'Không tìm thấy khóa học');
    if (!canEditResource(actor, course.ownerId)) {
      throw new ApiError(403, 'Không đủ quyền xem danh sách học viên của khóa này');
    }

    const chapters = db.chapters.filter((ch) => ch.courseId === course.id);
    const chIds = new Set(chapters.map((c) => c.id));
    const courseLessons = db.lessons.filter((l) => chIds.has(l.chapterId));
    const courseProblemIds = new Set(
      courseLessons.map((l) => l.problemId).filter((x): x is string => Boolean(x))
    );

    const enrollments = (db.enrollments ?? []).filter((e) => e.courseId === course.id);
    return enrollments.map((enr) => {
      const u = db.users.find((x) => x.id === enr.userId);
      const completed = courseLessons.filter((l) =>
        isLessonCompletedForUser(db, enr.userId, l.id, l.problemId)
      ).length;
      const total = courseLessons.length;
      const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;

      const userCourseSubs = db.submissions
        .filter((s) => s.userId === enr.userId && courseProblemIds.has(s.problemId))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const latest = userCourseSubs[0];
      const latestProb = latest ? db.problems.find((p) => p.id === latest.problemId) : null;

      return {
        userId: enr.userId,
        displayName: u?.displayName ?? 'Người học',
        email: u?.email ?? '',
        enrolledAt: enr.enrolledAt,
        completedLessons: completed,
        totalLessons: total,
        progressPercent,
        lastSubmission: latest
          ? {
              problemCode: latestProb?.code ?? 'N/A',
              verdict: latest.verdict,
              createdAt: latest.createdAt,
            }
          : null,
      };
    });
  },

  async validateProblemSolution(
    problemId: string,
    req: ValidateSolutionRequest,
    token?: string | null
  ): Promise<ValidateSolutionResponse> {
    await delay(550);
    const db = loadDb();
    const user = requireManageRole(db, token);
    const prob = db.problems.find((p) => p.id === problemId);
    if (!prob) throw new ApiError(404, 'Không tìm thấy bài tập');
    if (!canEditResource(user, prob.ownerId)) throw new ApiError(403, 'Không đủ quyền');

    const allTests = db.testCases
      .filter((tc) => tc.problemId === prob.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    if (allTests.length === 0) {
      throw new ApiError(400, 'Bài tập chưa có bộ test nào để đối chiếu.');
    }

    const analysis = analyzeSourceCode(req.language, req.sourceCode);
    const base = baseMetricsForLang(req.language);

    if (analysis.compileError) {
      return {
        isValid: false,
        verdict: 'CE',
        passedCount: 0,
        totalCount: allTests.length,
        compileOutput: analysis.compileError,
        testResults: [],
      };
    }

    let overallVerdict: Verdict = 'AC';
    const results = allTests.map((tc, i) => {
      const computed = computeReferenceOutput(prob.code, tc.input);
      let v: Verdict = analysis.forcedVerdict ?? 'AC';
      if (!analysis.forcedVerdict && computed !== null && computed.trim() !== tc.expectedOutput.trim()) {
        v = 'WA';
      }
      if (overallVerdict === 'AC' && v !== 'AC') {
        overallVerdict = v;
      }
      return {
        id: `val-${Date.now()}-${i}`,
        submissionId: 'validate',
        testCaseId: tc.id,
        orderIndex: tc.orderIndex,
        isSample: tc.isSample,
        verdict: v,
        timeMs: base.timeMs + ((i * 5) % 15),
        memoryKb: base.memoryKb + ((i * 50) % 200),
      };
    });

    const passedCount = results.filter((r) => r.verdict === 'AC').length;
    return {
      isValid: overallVerdict === 'AC',
      verdict: overallVerdict,
      passedCount,
      totalCount: allTests.length,
      compileOutput: null,
      testResults: results,
    };
  },

  // ==================== P2: DISCUSSION (F14), EDITORIAL (F15), AI HINT (F16) ====================
  async getProblemComments(code: string, token?: string | null): Promise<ProblemComment[]> {
    await delay(120);
    const db = loadDb();
    const user = getCurrentUser(db, token);
    const prob = db.problems.find((p) => p.code.toUpperCase() === code.toUpperCase());
    if (!prob) throw new ApiError(404, 'Không tìm thấy bài tập');

    const list = (db.comments ?? [])
      .filter((c) => c.problemId === prob.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return list.map((c) => {
      const author = db.users.find((u) => u.id === c.userId);
      const canDelete = Boolean(
        user && (user.id === c.userId || user.role === 'Admin' || prob.ownerId === user.id)
      );
      return {
        id: c.id,
        problemId: c.problemId,
        userId: c.userId,
        userDisplayName: author?.displayName ?? 'Người dùng',
        userRole: author?.role ?? 'Learner',
        content: c.content,
        createdAt: c.createdAt,
        canDelete,
      };
    });
  },

  async createProblemComment(
    code: string,
    content: string,
    token?: string | null
  ): Promise<ProblemComment> {
    await delay(160);
    const db = loadDb();
    const user = requireUser(db, token);
    const prob = db.problems.find((p) => p.code.toUpperCase() === code.toUpperCase());
    if (!prob) throw new ApiError(404, 'Không tìm thấy bài tập');

    const trimmed = content.trim();
    if (!trimmed) {
      throw new ApiError(400, 'Nội dung bình luận không được để trống.');
    }
    if (trimmed.length > 1000) {
      throw new ApiError(400, 'Bình luận tối đa 1000 ký tự.');
    }

    if (!db.comments) db.comments = [];
    const created = {
      id: `cmt-${Date.now()}`,
      problemId: prob.id,
      userId: user.id,
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    db.comments.push(created);
    saveDb(db);

    return {
      ...created,
      userDisplayName: user.displayName,
      userRole: user.role,
      canDelete: true,
    };
  },

  async deleteProblemComment(commentId: string, token?: string | null): Promise<void> {
    await delay(130);
    const db = loadDb();
    const user = requireUser(db, token);
    const cmt = (db.comments ?? []).find((c) => c.id === commentId);
    if (!cmt) throw new ApiError(404, 'Không tìm thấy bình luận');
    const prob = db.problems.find((p) => p.id === cmt.problemId);
    const allowed =
      user.id === cmt.userId || user.role === 'Admin' || Boolean(prob && prob.ownerId === user.id);
    if (!allowed) {
      throw new ApiError(403, 'Không đủ quyền xóa bình luận của người khác.');
    }
    db.comments = (db.comments ?? []).filter((c) => c.id !== commentId);
    saveDb(db);
  },

  async getProblemEditorial(code: string, token?: string | null): Promise<ProblemEditorialResponse> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireUser(db, token);
    const prob = db.problems.find((p) => p.code.toUpperCase() === code.toUpperCase());
    if (!prob) throw new ApiError(404, 'Không tìm thấy bài tập');

    const isSolved = db.submissions.some(
      (s) => s.userId === user.id && s.problemId === prob.id && s.status === 'Done' && s.verdict === 'AC'
    );
    const canBypass = user.role === 'Admin' || prob.ownerId === user.id;

    if (!isSolved && !canBypass) {
      throw new ApiError(
        403,
        'Lời giải đang khóa',
        'Bạn cần nộp bài đạt kết quả AC trước khi xem lời giải chi tiết (Editorial) của Tác giả.'
      );
    }

    const fallbackEditorial = `### Hướng tiếp cận cho bài #${prob.code} — ${prob.title}\n\n- **Chủ đề:** ${prob.tags.join(', ')}\n- **Giới hạn thời gian:** ${prob.timeLimitMs} ms\n\nHãy phân tích kỹ miền giá trị đầu vào để chọn kiểu dữ liệu 64-bit khi cần và kiểm tra các trường hợp biên (mảng 1 phần tử, số âm, giá trị 0).`;

    return {
      problemCode: prob.code,
      editorialMarkdown: prob.editorialMarkdown?.trim() || fallbackEditorial,
    };
  },

  async getProblemAiHint(
    code: string,
    req: AiHintRequest,
    token?: string | null
  ): Promise<AiHintResponse> {
    await delay(420);
    const db = loadDb();
    requireUser(db, token);
    const prob = db.problems.find((p) => p.code.toUpperCase() === code.toUpperCase());
    if (!prob) throw new ApiError(404, 'Không tìm thấy bài tập');

    const codeUpper = prob.code.toUpperCase();
    const notes: string[] = [];

    if (
      codeUpper === 'SUM2' &&
      (req.language === 'cpp' || req.language === 'c') &&
      !/long\s+long|int64_t/.test(req.sourceCode)
    ) {
      notes.push(
        '- **Phát hiện trong code hiện tại của bạn:** Bạn đang dùng kiểu số nguyên 32-bit. Với dữ liệu tới $10^{15}$, tổng sẽ vượt quá $2.14 \\times 10^9$ gây tràn số ở các test ẩn!'
      );
    }

    if (codeUpper === 'SUM2') {
      notes.push(
        '- **Hướng đi:** Đọc hai số nguyên từ luồng chuẩn, lưu bằng kiểu số nguyên 64-bit có dấu và in ra tổng trên một dòng duy nhất.'
      );
    } else if (codeUpper === 'PRIME') {
      notes.push(
        '- **Ý tưởng tối ưu:** Không duyệt hết từ $2$ đến $n-1$ vì $n \\le 10^{12}$ sẽ quá thời gian (`TLE`). Nếu $n$ có ước lớn hơn $\\sqrt{n}$ thì chắc chắn nó cũng có ước nhỏ hơn hoặc bằng $\\sqrt{n}$.',
        '- **Trường hợp biên dễ quên:** Kiểm tra riêng khi $n < 2$ ($n = 0$ hoặc $n = 1$).'
      );
    } else if (codeUpper === 'MAXARR') {
      notes.push(
        '- **Bẫy khởi tạo:** Đừng khởi tạo giá trị lớn nhất bằng `0` vì toàn bộ mảng có thể là số âm! Hãy khởi tạo bằng phần tử đầu tiên của mảng.'
      );
    } else if (codeUpper === 'TWOSUM') {
      notes.push(
        '- **Độ phức tạp cần đạt:** Hai vòng lặp lồng nhau $O(N^2)$ với $N = 2 \\times 10^5$ sẽ bị `TLE`.',
        '- **Hướng tối ưu $O(N)$:** Khi duyệt tới phần tử $x$, số cần ghép cặp với nó là $K - x$. Hãy dùng cấu trúc bảng băm (Hash Map / Dictionary) để đếm số lần $K - x$ đã xuất hiện trước đó.'
      );
    } else if (codeUpper === 'PALIN') {
      notes.push(
        '- **Hướng tiếp cận:** Dùng kỹ thuật hai con trỏ đặt ở đầu và cuối xâu, tiến dần vào giữa và so sánh từng cặp ký tự đối xứng.'
      );
    } else {
      notes.push(
        `- **Chủ đề gợi ý:** Bài toán thuộc nhóm **${prob.tags.join(', ')}** (độ khó **${prob.difficulty}**).`,
        `- **Ngân sách thời gian:** Giới hạn ${prob.timeLimitMs} ms cho phép khoảng $10^7 - 10^8$ phép tính cơ bản; hãy ước lượng kích thước dữ liệu lớn nhất trước khi chọn thuật toán.`
      );
    }

    notes.push(
      '\n*(Trợ lý AI chỉ gợi ý hướng tư duy và trường hợp biên theo quy tắc học tập, không cung cấp mã nguồn giải sẵn).* '
    );

    return {
      hintMarkdown: `### 💡 Gợi ý tư duy cho bài #${prob.code}\n\n${notes.join('\n')}`,
    };
  },

  // ==================== ANALYTICS DASHBOARD ====================
  async getManageStats(token?: string | null): Promise<ManageDashboardStats> {
    await delay(140);
    const db = loadDb();
    syncSubmissionState(db);
    const user = requireManageRole(db, token);
    const isAdmin = user.role === 'Admin';

    const scopedCourses = isAdmin
      ? db.courses
      : db.courses.filter((c) => c.ownerId === user.id);
    const scopedCourseIds = new Set(scopedCourses.map((c) => c.id));
    const scopedChapterIds = new Set(
      db.chapters.filter((ch) => scopedCourseIds.has(ch.courseId)).map((ch) => ch.id)
    );
    const scopedLessons = db.lessons.filter((l) => scopedChapterIds.has(l.chapterId));

    const scopedProblems = isAdmin
      ? db.problems
      : db.problems.filter((p) => p.ownerId === user.id);
    const scopedProblemIds = new Set(scopedProblems.map((p) => p.id));
    const scopedTestCases = db.testCases.filter((tc) => scopedProblemIds.has(tc.problemId));

    const doneSubs = db.submissions.filter(
      (s) => s.status === 'Done' && (isAdmin || scopedProblemIds.has(s.problemId))
    );

    const verdictBreakdown: Record<Verdict, number> = {
      AC: 0,
      WA: 0,
      TLE: 0,
      MLE: 0,
      RE: 0,
      CE: 0,
      IE: 0,
    };
    const languageBreakdown: Record<ProgrammingLanguage, number> = {
      c: 0,
      cpp: 0,
      python: 0,
      java: 0,
    };

    for (const s of doneSubs) {
      if (s.verdict) {
        verdictBreakdown[s.verdict] = (verdictBreakdown[s.verdict] || 0) + 1;
      }
      languageBreakdown[s.language] = (languageBreakdown[s.language] || 0) + 1;
    }

    const enrolledLearnerIds = new Set(
      (db.enrollments ?? [])
        .filter((e) => scopedCourseIds.has(e.courseId))
        .map((e) => e.userId)
    );

    const problemStats = scopedProblems
      .map((p) => {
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
      })
      .sort((a, b) => b.submissionCount - a.submissionCount);

    return {
      scope: isAdmin ? 'all' : 'author',
      totalUsers: isAdmin ? db.users.length : enrolledLearnerIds.size,
      totalLearners: isAdmin
        ? db.users.filter((u) => u.role === 'Learner').length
        : enrolledLearnerIds.size,
      totalAuthors: db.users.filter((u) => u.role === 'Author').length,
      publishedCourses: scopedCourses.filter((c) => c.status === 'Published').length,
      draftCourses: scopedCourses.filter((c) => c.status === 'Draft').length,
      totalLessons: scopedLessons.length,
      totalProblems: scopedProblems.length,
      totalTestCases: scopedTestCases.length,
      totalSubmissions: doneSubs.length,
      acRatePercent:
        doneSubs.length > 0 ? Math.round((verdictBreakdown.AC / doneSubs.length) * 100) : 0,
      verdictBreakdown,
      languageBreakdown,
      problemStats,
    };
  },
};
