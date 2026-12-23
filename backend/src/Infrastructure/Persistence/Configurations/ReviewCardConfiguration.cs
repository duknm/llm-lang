// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class ReviewCardConfiguration : IEntityTypeConfiguration<ReviewCard>
{
    public void Configure(EntityTypeBuilder<ReviewCard> builder)
    {
        builder.HasIndex(c => new { c.UserId, c.WordId }).IsUnique();
        builder.HasIndex(c => new { c.UserId, c.DueAt });
        builder.Property(c => c.Reps).IsConcurrencyToken();

        builder.HasOne(c => c.User).WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        // Restrict: removing a word must never silently erase learners' progress.
        builder.HasOne(c => c.Word).WithMany().HasForeignKey(c => c.WordId).OnDelete(DeleteBehavior.Restrict);
    }
}
