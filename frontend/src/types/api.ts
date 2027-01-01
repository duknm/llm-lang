// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm type ghép đề; danh sách quiz của khóa có questionGroups
// 2027-01-01: thêm nextDueAt cho Mistakes và MistakeCourse
// 2026-12-31: thêm type của Sổ câu sai
// 2026-12-30: thêm StoredPicture, PictureDeletion (của functions/images, không phải của API)
// 2026-12-30: thêm loại câu NumberAnswer; languageCode rỗng là khóa không gắn ngôn ngữ
// 2026-12-30: MyAssignment và MyAssignmentResult có thêm serverNow
// 2026-12-29: thêm type bài tập về nhà, mã lỗi QuizErrorCode; kết quả nộp quiz có submittedAt, isRepeat, answersOpenAt
// 2026-12-29: thêm AdminUser; ghi chú lỗi 429 của đổi mật khẩu
// 2026-12-29: thêm type kết quả của lớp theo từng bài quiz
// 2026-12-29: xem một lần làm của người học có thêm lựa chọn, giải thích, chữ để nghe và bài đọc
// 2026-12-28: thêm type nhập chương từ file
// 2026-12-28: quiz có bài đọc dùng chung và giới hạn thời gian
// 2026-12-26: thêm WordForm, User.wordForms, tên và font hai dạng chữ của Language, ReviewWord
// 2026-12-25: ghi chú lỗi 429 của nhập mã mời
// 2026-12-25: thêm CourseVisibility; khóa học và UpsertCourseInput có visibility
// 2026-12-24: từ của bài có id ở API quản lý; thẻ ôn có courseId, courseTitle, example, ttsLocale; thêm LessonReviewStatus, ReviewCourse
// 2026-12-23: thêm type tiến độ lớp; danh sách người học trả { total, learners } và có hoạt động gần nhất, số mục còn yếu
// 2026-12-23: LessonDetail có language và words; thêm type từ của bài; câu quiz quản lý có wordText
// 2026-12-23: quiz quản lý có version; kết quả làm quiz có passPercent
// 2026-12-23: thêm type quiz; khóa học có languageCode, languageName, track; LessonDetail có quiz
// 2026-12-23: thêm type từ vựng và ôn tập (Language, WordList, ReviewCard, SubmitReviewInput...)
// 2026-12-23: ghi chú lỗi 429 của đăng nhập / đăng ký
// 2026-12-18: gỡ type bài tập, test, chạy thử, bài nộp, verdict, bảng xếp hạng, bình luận, lời giải, gợi ý AI; sửa LessonSummary, LessonDetail, UserProfileStats, CourseLearnerProgress, ManageDashboardStats, UpsertLessonInput cho khớp backend

/**
 * API contract (DTOs) between the React frontend and the ASP.NET Core backend.
 * - Roles: Learner / Author / Admin
 * - Errors: ProblemDetails (RFC 7807)
 * - 429: login (10/minute) and register (5/hour) are limited per IP, joining with an invite code and changing one's
 *   password (10/10 minutes each) per account; `detail` is a Vietnamese message
 */
export type UserRole = 'Learner' | 'Author' | 'Admin';

export type CourseStatus = 'Draft' | 'Published';
export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced';

/** Which written forms of a word to show. A word without `textAlt` always shows `text`. */
export type WordForm = 'Both' | 'Text' | 'TextAlt';

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
  /**
   * The user's own choices by language code; a language that is not in it shows both forms.
   * Missing from an API older than this field, null or missing in the answers of `/api/admin/*`.
   */
  wordForms?: Record<string, WordForm> | null;
}

/** One account in the list of the Admin. */
export interface AdminUser extends User {
  /** Courses this user owns, whatever the role is now. Missing from an API older than this field. */
  courseCount?: number;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

/** Independent of the status: a draft is hidden either way. */
export type CourseVisibility = 'Public' | 'Private';

export interface CourseSummary {
  id: string;
  ownerId: string;
  ownerName: string;
  slug: string;
  title: string;
  description: string;
  level: CourseLevel;
  thumbnailUrl?: string | null;
  /** null for a course that teaches no language, such as Math. */
  languageCode: string | null;
  languageName: string | null;
  /** Subject or exam, e.g. "Toán 6", "HSK". */
  track: string | null;
  status: CourseStatus;
  /** Missing when the API is older than this field. The invite code is never here: see `getInviteCode`. */
  visibility?: CourseVisibility;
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
  /** null when the lesson has no quiz: the learner then marks it as done. */
  quiz: LessonQuiz | null;
  /** null when the course has no language yet. */
  language: Language | null;
  words: LessonWord[];
  isCompleted: boolean;
  lessonPosition?: number;
  totalCourseLessons?: number;
  prevLessonId?: string | null;
  prevLessonTitle?: string | null;
  nextLessonId?: string | null;
  nextLessonTitle?: string | null;
}

/** A word the author listed for one lesson. Unlike `ReviewWord`, it is not part of the shared vocabulary. */
export interface LessonWord {
  text: string;
  /** Second written form; null when it is the same as `text`. */
  textAlt: string | null;
  reading: string | null;
  meaningVi: string;
  example: string | null;
}

/** Read and saved as a whole. Send back the `version` that was loaded; it is 0 before the first save. */
export interface ManageLessonWords {
  version: number;
  words: ManageLessonWord[];
}

/**
 * With `id` the word is updated in place and learners keep their cards for it. Without it, the API looks for a saved
 * word with the same content. Always set in answers, except from an API older than this field.
 */
export interface ManageLessonWord extends LessonWord {
  id?: string;
}

export interface UpsertCourseInput {
  slug: string;
  title: string;
  description: string;
  level: CourseLevel;
  thumbnailUrl?: string | null;
  orderIndex: number;
  sequentialLock?: boolean;
  /** Empty for no language. The API refuses null, and refuses to take the language from a course that has words. */
  languageCode: string;
  track?: string | null;
  /** Left out: keeps the current value, or Public for a new course. */
  visibility?: CourseVisibility;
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
  /** Latest attempt or completed lesson in this course; null when there is none. */
  lastActivityAt: string | null;
  weakWordCount: number;
  /** Questions that test no particular word. */
  weakQuestionCount: number;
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

/**
 * Chapters with everything in them, in order. At most 20 chapters, 100 lessons in each and 200 in all, 5 MB. What is
 * optional may be left out. How authors write it as a file: docs/CONTENT-FORMAT.md.
 */
export interface ImportChaptersInput {
  chapters: {
    title: string;
    /** At least one. */
    lessons: ImportLessonInput[];
  }[];
}

export interface ImportLessonInput {
  title: string;
  contentMarkdown?: string;
  videoUrl?: string;
  words?: (Pick<LessonWord, 'text' | 'meaningVi'> & Partial<LessonWord>)[];
  /** Like `UpsertQuizInput`, without ids and version: everything is new. */
  quiz?: {
    /** 80 when left out. */
    passPercent?: number;
    timeLimitMinutes?: number;
    passages?: { title?: string; content: string; source?: string }[];
    questions: {
      type: QuizQuestionType;
      prompt: string;
      audioText?: string;
      options?: string[];
      answers: string[];
      explanation?: string;
      wordText?: string;
      passageIndex?: number;
    }[];
  };
}

/** How many of each were created. */
export interface ImportChaptersResult {
  chapters: number;
  lessons: number;
  words: number;
  questions: number;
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

// Quizzes. A lesson with a quiz is completed only by passing it.

/** `NumberAnswer`: typed as well, but compared by value, so 0,5 and 1/2 are the same. */
export type QuizQuestionType = 'SingleChoice' | 'TypedAnswer' | 'NumberAnswer';

export interface LessonQuiz {
  questionCount: number;
  passPercent: number;
  /** Rounded down; null before the first attempt. */
  bestScorePercent: number | null;
  /** null for no limit. Not sent by an API older than time limits. */
  timeLimitMinutes?: number | null;
}

/** A text shared by questions that stand next to each other. Plain text with formulas, [u] and [b] marks (see `MarkedText`). */
export interface QuizPassage {
  id: string;
  /** At most 200 characters. */
  title: string | null;
  /** At most 10,000 characters. */
  content: string;
  /** At most 300 characters. */
  source: string | null;
}

/** A question before submitting: the API never sends its answers, explanation or word here. */
export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  /** Text to read aloud. */
  audioText: string | null;
  /** Empty unless it is a SingleChoice. */
  options: string[];
  passageId?: string | null;
}

export interface Quiz {
  passPercent: number;
  /** null when the course has no language yet. */
  language: Language | null;
  /** 1 to 300, null for no limit. The browser keeps the time: the API also accepts late answers. */
  timeLimitMinutes?: number | null;
  /** In the order of their questions. Not sent by an API older than passages. */
  passages?: QuizPassage[];
  questions: QuizQuestion[];
}

/** Every question of the quiz must be sent; a blank one has an empty answer. 409 when the quiz has changed. */
export interface SubmitQuizAnswer {
  questionId: string;
  answer: string;
}

export interface QuizAnswerResult {
  questionId: string;
  isCorrect: boolean;
  correctAnswers: string[];
  explanation: string | null;
  /** What was graded: with `isRepeat`, the page may hold a newer answer. Not sent by an API older than `clientId`. */
  givenAnswer?: string;
}

/**
 * `ApiError.code` of a 409 while taking a quiz. An API older than these codes sends none, and then it means `QuizChanged`.
 * `AttemptsUsedUp` and `AssignmentClosed` only come for homework.
 */
export type QuizErrorCode = 'QuizChanged' | 'AttemptsUsedUp' | 'AssignmentClosed';

export interface QuizAttemptResult {
  correctCount: number;
  totalCount: number;
  /** Rounded down. */
  scorePercent: number;
  /** The pass mark used for grading; the author may have changed it since the quiz was loaded. */
  passPercent: number;
  passed: boolean;
  /** Empty until `answersOpenAt`. */
  results: QuizAnswerResult[];
  // Not sent by an API older than `clientId`.
  submittedAt?: string;
  /** This `clientId` had been submitted before, at `submittedAt`: that result, and nothing new was graded. */
  isRepeat?: boolean;
  /** Homework that hides its answers until then; null when they are not hidden. */
  answersOpenAt?: string | null;
}

/** Author / Admin view, with answers. */
export interface ManageQuizQuestion extends QuizQuestion {
  answers: string[];
  explanation: string | null;
  /** The word this question tests, at most 200 characters. */
  wordText: string | null;
}

export interface ManageQuiz {
  /** Goes up with every save. */
  version: number;
  passPercent: number;
  timeLimitMinutes?: number | null;
  /** At most 20, each with at least one question. Not sent by an API older than passages. */
  passages?: QuizPassage[];
  questions: ManageQuizQuestion[];
}

/** With `id` a question or passage is updated in place; without it, it is new. Those left out are deleted. */
export interface UpsertQuizInput {
  /** The version that was loaded; null to create the quiz. */
  version: number | null;
  passPercent: number;
  timeLimitMinutes?: number | null;
  /** Without this field the API takes the page for an old one: 409 when the quiz has passages or a time limit. */
  passages?: (Omit<QuizPassage, 'id'> & { id?: string })[];
  /** `passageIndex` is a position in `passages`. The questions of a passage must stand together. */
  questions: (Omit<ManageQuizQuestion, 'id' | 'passageId'> & { id?: string; passageIndex?: number | null })[];
}

// Class progress (Author / Admin). Only enrolled learners count, never the course owner.
// "Weak" means wrong in the learner's latest attempt at a quiz.

export interface CourseLearners {
  /** All learners; `learners` holds at most 500. */
  total: number;
  learners: CourseLearnerProgress[];
}

export interface LessonRef {
  id: string;
  title: string;
}

/** A word, or a question when `isQuestion`: its text is then the prompt. */
export interface WeakItem {
  text: string;
  isQuestion: boolean;
  /** Over every attempt, not only the latest. */
  wrongCount: number;
  /** Where it is still wrong. */
  lessons: LessonRef[];
}

export interface CourseWeakItem extends WeakItem {
  weakLearners: number;
  attemptedLearners: number;
}

export interface CourseWeakWords {
  language: Language | null;
  /** 0 when nobody has taken a quiz yet. */
  attemptedLearners: number;
  /** All items; `items` holds at most 50. */
  total: number;
  items: CourseWeakItem[];
}

/** Scores are rounded down, and null before the first attempt. */
export interface LearnerLesson {
  lessonId: string;
  title: string;
  chapterTitle: string;
  isCompleted: boolean;
  hasQuiz: boolean;
  attemptCount: number;
  bestScorePercent: number | null;
  latestScorePercent: number | null;
  latestAttemptAt: string | null;
  latestAttemptId: string | null;
}

export interface LearnerAttempt {
  id: string;
  /** null for homework. */
  lessonId: string | null;
  /** For homework, the title of the assignment. */
  lessonTitle: string;
  submittedAt: string;
  correctCount: number;
  totalCount: number;
  scorePercent: number;
  passed: boolean;
  /** The latest attempt at that quiz. */
  isLatest: boolean;
}

export interface LearnerProgress {
  courseTitle: string;
  language: Language | null;
  learner: CourseLearnerProgress;
  /** Every lesson, in course order. */
  lessons: LearnerLesson[];
  /** All items; `weakWords` holds at most 100. */
  weakTotal: number;
  weakWords: WeakItem[];
  /** All attempts; `recentAttempts` holds at most 20. */
  attemptTotal: number;
  recentAttempts: LearnerAttempt[];
}

/** What happened to the question since the attempt. `Edited`: same prompt, but the answers may have changed. */
export type QuestionState = 'Unchanged' | 'Edited' | 'PromptChanged' | 'Deleted';

export interface LearnerAnswer {
  prompt: string;
  wordText: string | null;
  givenAnswer: string;
  isCorrect: boolean;
  questionState: QuestionState;
  /** The answers of the question as it is now. Empty for `PromptChanged` and `Deleted`. */
  currentAnswers: string[];
  // Also of the question as it is now, and also empty for those two. Not sent by an API older than these fields.
  /** Also empty unless it is a SingleChoice. */
  options?: string[];
  explanation?: string | null;
  audioText?: string | null;
  passageId?: string | null;
}

/** The passage as it is now. */
export interface LearnerAttemptPassage extends QuizPassage {
  /** Saved since the attempt. Its questions can still be `Unchanged`. */
  isEdited: boolean;
}

export interface LearnerAttemptDetail {
  language: Language | null;
  attempt: LearnerAttempt;
  answers: LearnerAnswer[];
  /** Each passage of the answers once. Not sent by an API older than this field. */
  passages?: LearnerAttemptPassage[];
}

// How the class did at each quiz, by the latest attempt of each learner. Percentages are rounded down.

export interface CourseQuizSummary {
  lessonId: string;
  title: string;
  chapterId: string;
  chapterTitle: string;
  attemptedLearners: number;
  passedLearners: number;
  /** Like `lastSubmittedAt`, null before the first attempt. */
  averageScorePercent: number | null;
  lastSubmittedAt: string | null;
  /** Not sent by an API that cannot mix quizzes yet. */
  questionGroups?: QuestionGroup[];
}

/** The questions of one type that have no passage, or one passage with the types of its questions. */
export interface QuestionGroup {
  isPassage: boolean;
  count: number;
  types: QuizQuestionType[];
}

// Taking questions of a course for a quiz that is being written. Nothing is saved.

/** Either a chapter or a lesson. */
export interface QuizMixPick {
  chapterId?: string;
  lessonId?: string;
  count: number;
}

/** What is not to be taken. At most 300 questions and 100 passages. `passageIndex` is a position in `passages`. */
export interface QuizMixAvoid {
  questions: (Pick<ManageQuizQuestion, 'type' | 'prompt' | 'audioText' | 'options' | 'answers'> & { passageIndex: number | null })[];
  passages: Pick<QuizPassage, 'title' | 'content'>[];
}

export interface QuizMixInput {
  /** At most 100 questions together. */
  picks: QuizMixPick[];
  /** Null for every type. A passage is only taken when all of its questions are of these types. */
  types: QuizQuestionType[] | null;
  prefersMissed: boolean;
  isShuffled: boolean;
  exceptLessonId: string | null;
  /** How many more passages fit, 0 to 20. */
  passageRoom: number;
  avoid: QuizMixAvoid;
}

export type MixShortfall = 'NotEnough' | 'WholePassages' | 'NoPassageRoom' | 'SourceGone';

export interface QuizMix {
  /** In the order to add them, without ids. The questions of a passage stand together. */
  questions: (Omit<ManageQuizQuestion, 'id' | 'passageId'> & { lessonId: string; passageIndex: number | null })[];
  passages: Omit<QuizPassage, 'id'>[];
  /** In the order they were asked for. `shortfall` is null when there were enough. */
  picks: { takenCount: number; shortfall: MixShortfall | null }[];
}

/** Counts the questions of the latest attempts at every quiz of the chapter. */
export interface ChapterScore {
  chapterId: string;
  title: string;
  correctCount: number;
  totalCount: number;
  correctPercent: number;
  attemptedLearners: number;
}

export interface CourseQuizzes {
  learnerCount: number;
  /** Every lesson with a quiz, in course order. */
  quizzes: CourseQuizSummary[];
  /** Only those where someone has taken a quiz, in course order. */
  chapters: ChapterScore[];
}

/** The latest attempt, except `bestScorePercent`. */
export interface QuizLearner {
  userId: string;
  displayName: string;
  email: string;
  latestAttemptId: string;
  submittedAt: string;
  scorePercent: number;
  passed: boolean;
  bestScorePercent: number;
  attemptCount: number;
}

export interface AnswerCount {
  text: string;
  learners: number;
}

/** A question as it is now. Only counts answers to this very prompt, not those from before it was changed. */
export interface QuestionStats {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  answers: string[];
  explanation: string | null;
  audioText: string | null;
  wordText: string | null;
  passageId: string | null;
  answeredLearners: number;
  /** Includes `blankLearners`. */
  wrongLearners: number;
  blankLearners: number;
  /** null when nobody has answered. */
  wrongPercent: number | null;
  /** Every option; empty unless it is a SingleChoice. */
  options: AnswerCount[];
  /** Chose an option that is not there any more. */
  unmatchedLearners: number;
  /** Of typed answers: at most 5, the most common first, without blank ones. Numbers of the same value count as one. */
  wrongAnswers: AnswerCount[];
  /** Someone answered before the question was saved last, so it may have been graded with other answers. */
  hasEditedAnswers: boolean;
}

export interface CourseQuiz {
  language: Language | null;
  lessonId: string;
  title: string;
  /** Of today. Whether someone passed was decided when they submitted. */
  passPercent: number;
  learnerCount: number;
  attemptedLearners: number;
  passedLearners: number;
  averageScorePercent: number | null;
  highestScorePercent: number | null;
  lowestScorePercent: number | null;
  /** At most 500 each, by enrollment. The numbers are about everyone. */
  attempted: QuizLearner[];
  notAttempted: { userId: string; displayName: string; email: string }[];
  questions: QuestionStats[];
  /** Each one once, in the order of the questions. */
  passages: QuizPassage[];
}

// Homework. All times are UTC ISO strings. An API older than this answers 404 to every route.

/** Late and in time follow the due time of the learner, and can change with it. `Overdue`: nothing submitted. */
export type AssignmentStatus = 'Waiting' | 'OnTime' | 'Late' | 'Overdue';

/** One assignment as its learner sees it. */
export interface MyAssignment {
  id: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  title: string;
  /** Plain text with line breaks, not Markdown. */
  note: string | null;
  questionCount: number;
  passPercent: number;
  timeLimitMinutes: number | null;
  /** The due time of this learner. */
  dueAt: string;
  allowLate: boolean;
  /** null for no limit. */
  maxAttempts: number | null;
  attemptCount: number;
  status: AssignmentStatus;
  /** Why nothing can be submitted now; null when it can. Stays null for 2 minutes after the due time. */
  refusalCode: Exclude<QuizErrorCode, 'QuizChanged'> | null;
  /** Seconds until the due time cuts off an attempt under way, 0 once it has passed; null when it never does. */
  closesInSeconds: number | null;
  /** null when the answers are not hidden, or not any more. */
  answersOpenAt: string | null;
  /** The time by which the API worked all of this out: the clock of the device may be wrong. */
  serverNow: string;
  /** The attempt that counts; null before the first one. */
  latest: {
    submittedAt: string;
    correctCount: number;
    totalCount: number;
    scorePercent: number;
    passed: boolean;
    /** The code it was submitted with: the same as in a draft means that the draft has arrived. */
    clientId: string | null;
  } | null;
}

/** The latest attempt. `answers` and `passages` are empty until `answersOpenAt`. */
export interface MyAssignmentResult extends LearnerAttemptDetail {
  answersOpenAt: string | null;
  /** See `MyAssignment`. */
  serverNow: string;
}

/**
 * A question of the learner's book of mistakes. Unlike `QuizQuestion` it comes with its answers, which the learner has seen
 * before. A page that asks the question again must not show them, `wordText` or `givenAnswer` until it is answered.
 */
export interface MistakeItem {
  questionId: string;
  courseId: string;
  /** One of the two: where it was answered wrong last. */
  lessonId: string | null;
  assignmentId: string | null;
  /** Title of that lesson or homework. */
  sourceTitle: string;
  type: QuizQuestionType;
  prompt: string;
  audioText: string | null;
  wordText: string | null;
  options: string[];
  correctAnswers: string[];
  explanation: string | null;
  passageId: string | null;
  /** The latest wrong answer, '' for none. */
  givenAnswer: string;
  wrongAt: string;
  /** Since then: 0 or 1. */
  rightCount: number;
  /** Until then another right answer does not count. Null when there is no right one yet. */
  retryAt: string | null;
  /** Goes back with the answer. */
  revision: string;
}

export interface MistakeCourse {
  id: string;
  title: string;
  language: Language | null;
  /** Like in `Mistakes`, of the whole book. */
  total: number;
  dueCount: number;
  nextDueAt: string | null;
}

export interface Mistakes {
  /** The counts are of the whole book; `items` has at most 300 of it, or 20 to practise. */
  total: number;
  dueCount: number;
  /** See `MistakesSummary`. */
  nextDueAt: string | null;
  /** Questions that have left the book. */
  rememberedCount: number;
  /** See `MyAssignment`. */
  serverNow: string;
  courses: MistakeCourse[];
  passages: QuizPassage[];
  items: MistakeItem[];
}

export interface MistakesSummary {
  total: number;
  dueCount: number;
  /** When the next question that has to wait is due. */
  nextDueAt: string | null;
  serverNow: string;
}

export interface CheckMistakeInput {
  /** A UUID made for this answer: sending it again gives the first result back. */
  id: string;
  answer: string;
  revision: string;
}

export interface CheckMistakeResult {
  isCorrect: boolean;
  /** The one that was graded. */
  givenAnswer: string;
  correctAnswers: string[];
  explanation: string | null;
  rightCount: number;
  retryAt: string | null;
  /** The question is not in the book any more. */
  hasLeft: boolean;
  serverNow: string;
}

export interface UpsertAssignmentInput {
  title: string;
  note: string | null;
  /** Must lie ahead, at most 366 days. When editing, the stored one may be sent back unchanged after it has passed. */
  dueAt: string;
  /** 1 to 20, null for no limit. */
  maxAttempts: number | null;
  allowLate: boolean;
  showAnswersAfterDue: boolean;
  isForWholeClass: boolean;
  /** At least one, all in the class; ignored for the whole class. */
  learnerIds?: string[];
  /** Only for creating: copies the quiz of this lesson and gives the assignment at once. Without it, a draft. */
  sourceLessonId?: string;
  /** Only for editing: the one that was loaded. */
  version?: number;
}

/** Author / Admin view. */
export interface Assignment {
  id: string;
  courseId: string;
  title: string;
  note: string | null;
  dueAt: string;
  maxAttempts: number | null;
  allowLate: boolean;
  showAnswersAfterDue: boolean;
  isForWholeClass: boolean;
  /** Who was chosen and is still in the class; empty for the whole class. */
  learnerIds: string[];
  /** null for a draft. */
  assignedAt: string | null;
  /** Goes up with every save of the assignment, not of its quiz or of the due time of one learner. */
  version: number;
  /** 0 for a draft without questions. */
  questionCount: number;
  passPercent: number | null;
  timeLimitMinutes: number | null;
  /** Everyone whose attempts are lost by deleting it, also those who see it no more. */
  learnersWithAttempts: number;
}

/** By the latest attempt of each learner. A draft has no learners. */
export interface AssignmentSummary {
  id: string;
  title: string;
  dueAt: string;
  assignedAt: string | null;
  isForWholeClass: boolean;
  questionCount: number;
  timeLimitMinutes: number | null;
  learnerCount: number;
  submittedLearners: number;
  lateLearners: number;
  overdueLearners: number;
  /** null before the first attempt. */
  averageScorePercent: number | null;
  learnersWithAttempts: number;
}

/** The last four are those of the latest attempt, null before the first one. */
export interface AssignmentLearner {
  userId: string;
  displayName: string;
  email: string;
  /** The one that counts for this learner. */
  dueAt: string;
  hasOwnDueAt: boolean;
  status: AssignmentStatus;
  attemptCount: number;
  latestAttemptId: string | null;
  submittedAt: string | null;
  scorePercent: number | null;
  passed: boolean | null;
}

export interface AssignmentResults {
  language: Language | null;
  learnerCount: number;
  submittedLearners: number;
  lateLearners: number;
  overdueLearners: number;
  passedLearners: number;
  averageScorePercent: number | null;
  highestScorePercent: number | null;
  lowestScorePercent: number | null;
  /** At most 500: overdue first, then waiting, late and in time. The numbers are about everyone. */
  learners: AssignmentLearner[];
  /** In the class, but without this homework unless they get a due time of their own. At most 500. */
  joinedAfterDue: { userId: string; displayName: string; email: string }[];
  questions: QuestionStats[];
  passages: QuizPassage[];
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
  /**
   * Names of the two written forms, e.g. "Giản thể" and "Phồn thể"; null for a language with one form. Like the two
   * below, missing from an API older than this field.
   */
  textName?: string | null;
  textAltName?: string | null;
  /** HTML lang attribute and CSS font-family of `textAlt`; null means the same as `text`. */
  textAltLang?: string | null;
  textAltFontFamily?: string | null;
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

/** Words of one lesson among the caller's review cards. */
export interface LessonReviewStatus {
  /** What this request added; 0 when only reading. */
  addedCount: number;
  startedCount: number;
  wordCount: number;
  /** Counts every source: the daily limit is per learner. */
  newCardsToday: number;
  dailyLimit: number;
}

/** A course whose lesson words the caller reviews. */
export interface ReviewCourse {
  courseId: string;
  title: string;
  languageName: string;
  startedCount: number;
  dueCount: number;
}

export type ReviewState = 'New' | 'Learning' | 'Review' | 'Relearning';
export type ReviewRating = 'Again' | 'Hard' | 'Good' | 'Easy';

/** A word of the shared vocabulary or of a lesson. */
export interface ReviewWord {
  id: string;
  languageCode: string;
  direction: string;
  fontFamily: string;
  /** Missing from an API older than this field, like `example`. */
  ttsLocale?: string;
  text: string;
  /** Second written form (e.g. traditional Chinese); null when it is the same as `text`. */
  textAlt: string | null;
  /** See `Language`. */
  textAltLang?: string | null;
  textAltFontFamily?: string | null;
  reading: string | null;
  meaningVi: string | null;
  /** Empty for a word of a lesson. */
  meaningsEn: string[];
  /** Only words of a lesson have one. */
  example?: string | null;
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
  /** The course of a lesson word; null for the shared vocabulary. */
  courseId?: string | null;
  courseTitle?: string | null;
  word: ReviewWord;
}

export interface DueCards {
  /** All due cards; `cards` may hold fewer. */
  total: number;
  cards: ReviewCard[];
}

/**
 * 409 when the card was already reviewed elsewhere (`reps` must be the stored value + 1).
 * 404 when it is gone or hidden: the author deleted the word, or the learner can no longer open the course.
 */
export interface SubmitReviewInput extends ReviewCardState {
  rating: ReviewRating;
  reviewedAt: string;
}

/** From functions/images of the web itself, not from the API. */
export interface StoredPicture {
  /** "/images/<id>.png" */
  path: string;
  size: number;
  /** Null when nobody knows. Such a picture is never deleted. */
  uploadedAt: string | null;
  isUsed: boolean;
  /** Not used, and uploaded long enough ago. */
  canDelete: boolean;
}

/** Also from functions/images. */
export interface PictureDeletion {
  deleted: string[];
  kept: { path: string; reason: 'used' | 'recent' | 'missing' | 'failed' }[];
}
