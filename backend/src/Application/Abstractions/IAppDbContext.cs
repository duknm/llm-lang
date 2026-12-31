// LỊCH SỬ THAY ĐỔI
// 2026-12-31: thêm DbSet lượt làm lại câu sai
// 2026-12-29: thêm DbSet bài tập về nhà
// 2026-12-28: thêm LockCourseAsync
// 2026-12-28: thêm DbSet bài đọc của quiz
// 2026-12-26: thêm DbSet UserWordForms
// 2026-12-23: thêm DbSet từ của bài học
// 2026-12-23: thêm DbSet quiz
// 2026-12-23: thêm DbSet từ vựng và ôn tập
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ DbSet của bài tập, test, bài nộp, bình luận

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Llm.Application.Abstractions;

public interface IAppDbContext
{
    DbSet<User> Users { get; }
    DbSet<Course> Courses { get; }
    DbSet<Chapter> Chapters { get; }
    DbSet<Lesson> Lessons { get; }
    DbSet<LessonWord> LessonWords { get; }
    DbSet<LessonWordSet> LessonWordSets { get; }
    DbSet<LessonProgress> LessonProgress { get; }
    DbSet<Enrollment> Enrollments { get; }
    DbSet<Language> Languages { get; }
    DbSet<Word> Words { get; }
    DbSet<WordList> WordLists { get; }
    DbSet<WordListEntry> WordListEntries { get; }
    DbSet<ReviewCard> ReviewCards { get; }
    DbSet<ReviewLog> ReviewLogs { get; }
    DbSet<Quiz> Quizzes { get; }
    DbSet<QuizQuestion> QuizQuestions { get; }
    DbSet<QuizPassage> QuizPassages { get; }
    DbSet<QuizAttempt> QuizAttempts { get; }
    DbSet<QuizAttemptAnswer> QuizAttemptAnswers { get; }
    DbSet<MistakeAnswer> MistakeAnswers { get; }
    DbSet<Assignment> Assignments { get; }
    DbSet<AssignmentLearner> AssignmentLearners { get; }
    DbSet<UserWordForm> UserWordForms { get; }

    /// <summary>
    /// Starts a transaction that holds the row of the course until it ends, so that whoever else calls this for the same
    /// course waits. Learners can still enroll meanwhile. The course may be gone by the time this returns.
    /// Disposing the transaction without a commit undoes everything.
    /// </summary>
    Task<IDbContextTransaction> LockCourseAsync(Guid courseId, CancellationToken ct);

    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
