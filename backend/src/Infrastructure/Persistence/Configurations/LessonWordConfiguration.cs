// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class LessonWordConfiguration : IEntityTypeConfiguration<LessonWord>
{
    public void Configure(EntityTypeBuilder<LessonWord> builder)
    {
        builder.Property(w => w.Text).HasMaxLength(200);
        builder.Property(w => w.TextAlt).HasMaxLength(200);
        builder.Property(w => w.Reading).HasMaxLength(200);
        builder.Property(w => w.MeaningVi).HasMaxLength(300);
        builder.Property(w => w.Example).HasMaxLength(500);

        builder.HasIndex(w => new { w.LessonId, w.OrderIndex });

        builder.HasOne(w => w.Lesson).WithMany(l => l.Words).HasForeignKey(w => w.LessonId).OnDelete(DeleteBehavior.Cascade);
    }
}
