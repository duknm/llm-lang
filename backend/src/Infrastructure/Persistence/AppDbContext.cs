using CodeForge.Application.Abstractions;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Infrastructure.Persistence;

public class AppDbContext(DbContextOptions<AppDbContext> options, TimeProvider clock)
    : DbContext(options), IAppDbContext
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Chapter> Chapters => Set<Chapter>();
    public DbSet<Lesson> Lessons => Set<Lesson>();
    public DbSet<Problem> Problems => Set<Problem>();
    public DbSet<TestCase> TestCases => Set<TestCase>();
    public DbSet<Submission> Submissions => Set<Submission>();
    public DbSet<SubmissionTestResult> SubmissionTestResults => Set<SubmissionTestResult>();
    public DbSet<LessonProgress> LessonProgress => Set<LessonProgress>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();
    public DbSet<ProblemComment> ProblemComments => Set<ProblemComment>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

    /// <summary>Enums are stored as their names, e.g. "Published", "AC".</summary>
    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        builder.Properties<UserRole>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<CourseStatus>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<CourseLevel>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<Difficulty>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<SubmissionStatus>().HaveConversion<string>().HaveMaxLength(20);
        builder.Properties<Verdict>().HaveConversion<string>().HaveMaxLength(10);
        builder.Properties<ProgrammingLanguage>().HaveConversion<string>().HaveMaxLength(20);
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
