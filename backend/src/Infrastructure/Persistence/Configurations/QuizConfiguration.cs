// LỊCH SỬ THAY ĐỔI
// 2026-12-29: quiz thuộc bài học hoặc bài tập về nhà
// 2026-12-23: Version là concurrency token
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class QuizConfiguration : IEntityTypeConfiguration<Quiz>
{
    public void Configure(EntityTypeBuilder<Quiz> builder)
    {
        builder.ToTable(t => t.HasCheckConstraint("ck_quizzes_one_owner", "num_nonnulls(lesson_id, assignment_id) = 1"));
        builder.HasIndex(q => q.LessonId).IsUnique();
        builder.HasIndex(q => q.AssignmentId).IsUnique();
        builder.Property(q => q.Version).IsConcurrencyToken();

        builder.HasOne(q => q.Lesson).WithOne(l => l.Quiz).HasForeignKey<Quiz>(q => q.LessonId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(q => q.Assignment).WithOne(a => a.Quiz).HasForeignKey<Quiz>(q => q.AssignmentId).OnDelete(DeleteBehavior.Cascade);
    }
}
