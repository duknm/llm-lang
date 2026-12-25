// LỊCH SỬ THAY ĐỔI
// 2026-12-25: thêm Visibility (mặc định Public trong DB) và InviteCode
// 2026-12-23: thêm Track và quan hệ Course → Language
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Courses;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class CourseConfiguration : IEntityTypeConfiguration<Course>
{
    public void Configure(EntityTypeBuilder<Course> builder)
    {
        builder.ToTable(t => t.HasCheckConstraint(
            "ck_courses_private_has_code", "visibility <> 'Private' OR invite_code IS NOT NULL"));
        builder.Property(c => c.Slug).HasMaxLength(200).IsRequired();
        builder.Property(c => c.Title).HasMaxLength(200).IsRequired();
        builder.Property(c => c.Description).HasMaxLength(2000);
        builder.Property(c => c.ThumbnailUrl).HasMaxLength(500);
        builder.Property(c => c.Track).HasMaxLength(50);
        builder.HasIndex(c => c.Slug).IsUnique();
        // The default lets an API from before this column create courses.
        builder.Property(c => c.Visibility).HasDefaultValue(CourseVisibility.Public);
        builder.Property(c => c.InviteCode).HasMaxLength(InviteCode.Length);
        builder.HasIndex(c => c.InviteCode).IsUnique();

        builder.HasOne(c => c.Owner).WithMany().HasForeignKey(c => c.OwnerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.Language).WithMany().HasForeignKey(c => c.LanguageId).OnDelete(DeleteBehavior.Restrict);
    }
}
