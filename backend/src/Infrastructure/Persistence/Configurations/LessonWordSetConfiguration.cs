// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class LessonWordSetConfiguration : IEntityTypeConfiguration<LessonWordSet>
{
    public void Configure(EntityTypeBuilder<LessonWordSet> builder)
    {
        builder.HasIndex(s => s.LessonId).IsUnique();
        builder.Property(s => s.Version).IsConcurrencyToken();

        builder.HasOne(s => s.Lesson).WithOne().HasForeignKey<LessonWordSet>(s => s.LessonId).OnDelete(DeleteBehavior.Cascade);
    }
}
