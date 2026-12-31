// LỊCH SỬ THAY ĐỔI
// 2026-12-31: thêm DbSet lượt làm lại câu sai
// 2026-12-29: thêm DbSet bài tập về nhà
// 2026-12-28: LockCourseAsync đóng transaction khi khóa dòng bị lỗi
// 2026-12-28: thêm LockCourseAsync
// 2026-12-28: thêm DbSet bài đọc của quiz
// 2026-12-26: thêm DbSet UserWordForms, lưu WordForm dạng chuỗi
// 2026-12-25: lưu CourseVisibility dạng chuỗi
// 2026-12-23: thêm DbSet từ của bài học
// 2026-12-23: thêm DbSet quiz, lưu QuizQuestionType dạng chuỗi
// 2026-12-23: thêm DbSet từ vựng và ôn tập, lưu ReviewState / ReviewRating dạng chuỗi
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ DbSet và enum conversion của bài tập, bài nộp, bình luận

using Llm.Application.Abstractions;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Llm.Infrastructure.Persistence;

public class AppDbContext(DbContextOptions<AppDbContext> options, TimeProvider clock)
    : DbContext(options), IAppDbContext
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Chapter> Chapters => Set<Chapter>();
    public DbSet<Lesson> Lessons => Set<Lesson>();
    public DbSet<LessonWord> LessonWords => Set<LessonWord>();
    public DbSet<LessonWordSet> LessonWordSets => Set<LessonWordSet>();
    public DbSet<LessonProgress> LessonProgress => Set<LessonProgress>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();
    public DbSet<Language> Languages => Set<Language>();
    public DbSet<Word> Words => Set<Word>();
    public DbSet<WordList> WordLists => Set<WordList>();
    public DbSet<WordListEntry> WordListEntries => Set<WordListEntry>();
    public DbSet<ReviewCard> ReviewCards => Set<ReviewCard>();
    public DbSet<ReviewLog> ReviewLogs => Set<ReviewLog>();
    public DbSet<Quiz> Quizzes => Set<Quiz>();
    public DbSet<QuizQuestion> QuizQuestions => Set<QuizQuestion>();
    public DbSet<QuizPassage> QuizPassages => Set<QuizPassage>();
    public DbSet<QuizAttempt> QuizAttempts => Set<QuizAttempt>();
    public DbSet<QuizAttemptAnswer> QuizAttemptAnswers => Set<QuizAttemptAnswer>();
    public DbSet<MistakeAnswer> MistakeAnswers => Set<MistakeAnswer>();
    public DbSet<Assignment> Assignments => Set<Assignment>();
    public DbSet<AssignmentLearner> AssignmentLearners => Set<AssignmentLearner>();
    public DbSet<UserWordForm> UserWordForms => Set<UserWordForm>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

    /// <summary>Enums are stored as their names, e.g. "Published", "Learner".</summary>
    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        builder.Properties<UserRole>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<CourseStatus>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<CourseVisibility>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<CourseLevel>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<ReviewState>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<ReviewRating>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<QuizQuestionType>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<WordForm>().HaveConversion<string>().HaveMaxLength(20);
    }

    public async Task<IDbContextTransaction> LockCourseAsync(Guid courseId, CancellationToken ct)
    {
        var transaction = await Database.BeginTransactionAsync(ct);
        // The in-memory database of the tests has no locks. NO KEY: enrolling must not wait, deleting the course must.
        try
        {
            if (Database.IsRelational())
                await Database.ExecuteSqlAsync($"SELECT 1 FROM courses WHERE id = {courseId} FOR NO KEY UPDATE", ct);
            return transaction;
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }

    /// <summary>Fills CreatedAt (when not set, so seed data keeps its dates) and UpdatedAt in UTC.</summary>
    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        foreach (var entry in ChangeTracker.Entries<Entity>())
        {
            if (entry.State == EntityState.Added && entry.Entity.CreatedAt == default)
                entry.Entity.CreatedAt = now;
            else if (entry.State == EntityState.Modified)
                entry.Entity.UpdatedAt = now;
        }
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }
}
