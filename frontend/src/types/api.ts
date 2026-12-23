// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm type từ vựng và ôn tập (Language, WordList, ReviewCard, SubmitReviewInput...)
// 2026-12-23: ghi chú lỗi 429 của đăng nhập / đăng ký
// 2026-12-18: gỡ type bài tập, test, chạy thử, bài nộp, verdict, bảng xếp hạng, bình luận, lời giải, gợi ý AI; sửa LessonSummary, LessonDetail, UserProfileStats, CourseLearnerProgress, ManageDashboardStats, UpsertLessonInput cho khớp backend

/**
 * API contract (DTOs) between the React frontend and the ASP.NET Core backend.
 * - Roles: Learner / Author / Admin
 * - Errors: ProblemDetails (RFC 7807)
 * - 429: login (10/minute) and register (5/hour) are limited per IP; `detail` is a Vietnamese message
 */
export type UserRole = 'Learner' | 'Author' | 'Admin';

export type CourseStatus = 'Draft' | 'Published';
export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced';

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
  orderIndex: number;
  isCompleted: boolean;
  lessonPosition?: number;
  totalCourseLessons?: number;
  prevLessonId?: string | null;
  prevLessonTitle?: string | null;
  nextLessonId?: string | null;
  nextLessonTitle?: string | null;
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
  orderIndex: number;
}

export interface ManageDashboardStats {
  scope: 'all' | 'author';
  totalUsers: number;
  totalLearners: number;
  totalAuthors: number;
  publishedCourses: number;
  draftCourses: number;
  totalLessons: number;
}

// Vocabulary and reviews. All times are UTC ISO strings.

export interface Language {
  code: string;
  name: string;
  nativeName: string;
  /** HTML dir attribute. */
  direction: string;
  /** CSS font-family value. */
  fontFamily: string;
  ttsLocale: string;
}

/** A set of words, with the caller's own progress in it. */
export interface WordList {
  id: string;
  code: string;
  languageCode: string;
  languageName: string;
  name: string;
  description: string;
  wordCount: number;
  startedCount: number;
  dueCount: number;
}

export interface StartWordListResult {
  addedCount: number;
  /** Counts every list: the daily limit is per learner. */
  newCardsToday: number;
  dailyLimit: number;
  remainingWords: number;
}

export type ReviewState = 'New' | 'Learning' | 'Review' | 'Relearning';
export type ReviewRating = 'Again' | 'Hard' | 'Good' | 'Easy';

export interface ReviewWord {
  id: string;
  languageCode: string;
  direction: string;
  fontFamily: string;
  text: string;
  /** Second written form (e.g. traditional Chinese); null when it is the same as `text`. */
  textAlt: string | null;
  reading: string | null;
  meaningVi: string | null;
  meaningsEn: string[];
}

/** FSRS-6 card state, computed by ts-fsrs in `lib/fsrs.ts` and stored by the API. */
export interface ReviewCardState {
  state: ReviewState;
  dueAt: string;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningStep: number;
  reps: number;
  lapses: number;
}

export interface ReviewCard extends ReviewCardState {
  id: string;
  lastReviewAt: string | null;
  word: ReviewWord;
}

export interface DueCards {
  /** All due cards; `cards` may hold fewer. */
  total: number;
  cards: ReviewCard[];
}

/** 409 when the card was already reviewed elsewhere (`reps` must be the stored value + 1). */
export interface SubmitReviewInput extends ReviewCardState {
  rating: ReviewRating;
  reviewedAt: string;
}
