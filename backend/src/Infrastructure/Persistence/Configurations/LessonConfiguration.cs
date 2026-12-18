// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ quan hệ Lesson → Problem

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class LessonConfiguration : IEntityTypeConfiguration<Lesson>
{
    public void Configure(EntityTypeBuilder<Lesson> builder)
    {
        builder.Property(l => l.Title).HasMaxLength(200).IsRequired();
        builder.Property(l => l.ContentMarkdown).IsRequired();
        builder.Property(l => l.VideoUrl).HasMaxLength(500);

        builder.HasOne(l => l.Chapter).WithMany(c => c.Lessons).HasForeignKey(l => l.ChapterId).OnDelete(DeleteBehavior.Cascade);
    }
}
