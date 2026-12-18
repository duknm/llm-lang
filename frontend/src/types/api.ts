/**
 * Định nghĩa toàn bộ hợp đồng dữ liệu (DTO / API Contract) giữa Frontend React và Backend ASP.NET Core.
 * Bám sát thiết kế 10 bảng CSDL và 21 REST endpoints tại Mục 5 kế hoạch Đồ án I:
 * - Phân quyền 3 vai trò: Learner / Author / Admin
 * - Chuẩn phân trang: { items, total, page, pageSize }
 * - Chuẩn lỗi HTTP: ProblemDetails (RFC 7807)
 */
export type UserRole = 'Learner' | 'Author' | 'Admin';

export type CourseStatus = 'Draft' | 'Published';
export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type ProgrammingLanguage = 'cpp' | 'python' | 'java' | 'c';

export type SubmissionStatus = 'Pending' | 'Judging' | 'Done';
export type Verdict = 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'CE' | 'IE';

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface CourseSummary {
  id: string;
  ownerId: string;
  ownerName: string;
  slug: string;
  title: string;
  description: string;
  level: CourseLevel;
  thumbnailUrl?: string | null;
  status: CourseStatus;
  orderIndex: number;
  chapterCount: number;
  lessonCount: number;
  completedLessons: number;
  progressPercent: number;
  isEnrolled?: boolean;
  sequentialLock?: boolean;
}

export interface LessonSummary {
  id: string;
  chapterId: string;
  title: string;
  videoUrl?: string | null;
  problemId?: string | null;
  problemCode?: string | null;
  problemTitle?: string | null;
  orderIndex: number;
  isCompleted: boolean;
  isLocked?: boolean;
}

export interface ChapterWithLessons {
  id: string;
  courseId: string;
  title: string;
  orderIndex: number;
  lessons: LessonSummary[];
}

export interface CourseDetail extends CourseSummary {
  chapters: ChapterWithLessons[];
}

export interface LessonDetail {
  id: string;
  chapterId: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  chapterTitle: string;
  title: string;
  contentMarkdown: string;
  videoUrl?: string | null;
  problemId?: string | null;
  problemCode?: string | null;
  problemTitle?: string | null;
  orderIndex: number;
  isCompleted: boolean;
  lessonPosition?: number;
  totalCourseLessons?: number;
  prevLessonId?: string | null;
  prevLessonTitle?: string | null;
  nextLessonId?: string | null;
  nextLessonTitle?: string | null;
}

export interface TestCase {
  id: string;
  problemId: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
  orderIndex: number;
}

export interface ProblemSummary {
  id: string;
  ownerId: string;
  ownerName: string;
  code: string;
  title: string;
  difficulty: Difficulty;
  timeLimitMs: number;
  memoryLimitKb: number;
  tags: string[];
  isPublic: boolean;
  isSolved: boolean;
  courseSlug?: string | null;
  courseTitle?: string | null;
}

export interface LinkedCourseLessonContext {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  lessonPosition: number;
  totalCourseLessons: number;
  isLessonCompleted: boolean;
  prevLessonId?: string | null;
  prevLessonTitle?: string | null;
  nextLessonId?: string | null;
  nextLessonTitle?: string | null;
}

export interface ProblemDetail extends ProblemSummary {
  statementMarkdown: string;
  sampleTestCases: TestCase[];
  linkedLessonContext?: LinkedCourseLessonContext | null;
  hasEditorial?: boolean;
  commentCount?: number;
}

export interface ManageProblemDetail extends ProblemDetail {
  editorialMarkdown?: string | null;
  allTestCases: TestCase[];
}

export interface RunCodeRequest {
  language: ProgrammingLanguage;
  sourceCode: string;
  input: string;
  problemCode?: string;
}

export interface RunCodeResponse {
  verdict: 'OK' | 'CE' | 'RE' | 'TLE';
  stdout: string;
  stderr: string;
  compileOutput?: string | null;
  timeMs: number;
  memoryKb: number;
}

export interface CreateSubmissionRequest {
  problemId: string;
  language: ProgrammingLanguage;
  sourceCode: string;
}

export interface SubmissionCreatedResponse {
  id: string;
  status: SubmissionStatus;
}

export interface SubmissionTestResult {
  id: string;
  submissionId: string;
  testCaseId: string;
  orderIndex: number;
  isSample: boolean;
  verdict: Verdict;
  timeMs: number;
  memoryKb: number;
}

export interface SubmissionSummary {
  id: string;
  userId: string;
  userDisplayName: string;
  problemId: string;
  problemCode: string;
  problemTitle: string;
  language: ProgrammingLanguage;
  status: SubmissionStatus;
  verdict: Verdict | null;
  passedCount: number;
  totalCount: number;
  maxTimeMs: number;
  maxMemoryKb: number;
  createdAt: string;
  canViewDetail: boolean;
}

export interface SubmissionDetail extends SubmissionSummary {
  sourceCode: string;
  compileOutput?: string | null;
  testResults: SubmissionTestResult[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  role: UserRole;
  solvedCount: number;
  totalSubmissions: number;
  lastAcAt: string;
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProblemDetailsError {
  title: string;
  detail?: string;
  status: number;
  errors?: Record<string, string[]>;
}

export interface UpsertCourseInput {
  slug: string;
  title: string;
  description: string;
  level: CourseLevel;
  thumbnailUrl?: string | null;
  orderIndex: number;
  sequentialLock?: boolean;
}

export interface UserProfileStats {
  user: User;
  solvedCount: number;
  totalSubmissions: number;
  acSubmissionsCount: number;
  favoriteLanguage: ProgrammingLanguage | null;
  languageCounts: Record<ProgrammingLanguage, number>;
  solvedProblems: Array<{
    id: string;
    code: string;
    title: string;
    difficulty: Difficulty;
    solvedAt: string;
  }>;
  enrolledCourses: CourseSummary[];
}

export interface CourseLearnerProgress {
  userId: string;
  displayName: string;
  email: string;
  enrolledAt: string;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  lastSubmission?: {
    problemCode: string;
    verdict: Verdict | null;
    createdAt: string;
  } | null;
}

export interface ValidateSolutionRequest {
  language: ProgrammingLanguage;
  sourceCode: string;
}

export interface ValidateSolutionResponse {
  isValid: boolean;
  verdict: Verdict;
  passedCount: number;
  totalCount: number;
  compileOutput?: string | null;
  testResults: SubmissionTestResult[];
}

export interface UpsertChapterInput {
  courseId: string;
  title: string;
  orderIndex: number;
}

export interface UpsertLessonInput {
  chapterId: string;
  title: string;
  contentMarkdown: string;
  videoUrl?: string | null;
  problemId?: string | null;
  orderIndex: number;
}

export interface UpsertProblemInput {
  code: string;
  title: string;
  statementMarkdown: string;
  editorialMarkdown?: string | null;
  difficulty: Difficulty;
  timeLimitMs: number;
  memoryLimitKb: number;
  tags: string[];
  isPublic: boolean;
  testCases?: Array<{
    input: string;
    expectedOutput: string;
    isSample: boolean;
    orderIndex: number;
  }>;
}

// ==================== P2: DISCUSSION (F14), EDITORIAL (F15), AI HINT (F16) ====================
export interface ProblemComment {
  id: string;
  problemId: string;
  userId: string;
  userDisplayName: string;
  userRole: UserRole;
  content: string;
  createdAt: string;
  canDelete: boolean;
}

export interface ProblemEditorialResponse {
  problemCode: string;
  editorialMarkdown: string;
}

export interface AiHintRequest {
  language: ProgrammingLanguage;
  sourceCode: string;
}

export interface AiHintResponse {
  hintMarkdown: string;
}

// ==================== ANALYTICS DASHBOARD (MANAGE STATS) ====================
export interface ManageDashboardStats {
  scope: 'all' | 'author';
  totalUsers: number;
  totalLearners: number;
  totalAuthors: number;
  publishedCourses: number;
  draftCourses: number;
  totalLessons: number;
  totalProblems: number;
  totalTestCases: number;
  totalSubmissions: number;
  acRatePercent: number;
  verdictBreakdown: Record<Verdict, number>;
  languageBreakdown: Record<ProgrammingLanguage, number>;
  problemStats: Array<{
    problemId: string;
    code: string;
    title: string;
    difficulty: Difficulty;
    submissionCount: number;
    acCount: number;
    acRatePercent: number;
  }>;
}
