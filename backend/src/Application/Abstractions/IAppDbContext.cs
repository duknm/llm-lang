using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Abstractions;

public interface IAppDbContext
{
    DbSet<User> Users { get; }
    DbSet<Course> Courses { get; }
    DbSet<Chapter> Chapters { get; }
    DbSet<Lesson> Lessons { get; }
    DbSet<Problem> Problems { get; }
    DbSet<TestCase> TestCases { get; }
    DbSet<Submission> Submissions { get; }
    DbSet<SubmissionTestResult> SubmissionTestResults { get; }
    DbSet<LessonProgress> LessonProgress { get; }
    DbSet<Enrollment> Enrollments { get; }
    DbSet<ProblemComment> ProblemComments { get; }

    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
