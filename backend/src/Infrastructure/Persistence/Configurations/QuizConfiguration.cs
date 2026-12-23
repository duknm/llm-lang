// LỊCH SỬ THAY ĐỔI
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
        builder.HasIndex(q => q.LessonId).IsUnique();
        builder.Property(q => q.Version).IsConcurrencyToken();

        builder.HasOne(q => q.Lesson).WithOne(l => l.Quiz).HasForeignKey<Quiz>(q => q.LessonId).OnDelete(DeleteBehavior.Cascade);
    }
}
