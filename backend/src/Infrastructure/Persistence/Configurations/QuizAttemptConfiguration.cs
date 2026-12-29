// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm ClientId (mã lượt làm) và Number (số thứ tự lần làm bài về nhà)
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class QuizAttemptConfiguration : IEntityTypeConfiguration<QuizAttempt>
{
    public void Configure(EntityTypeBuilder<QuizAttempt> builder)
    {
        // Rows without a value never clash: PostgreSQL takes every null for a different one.
        builder.HasIndex(a => new { a.UserId, a.QuizId, a.ClientId }).IsUnique();
        builder.HasIndex(a => new { a.UserId, a.QuizId, a.Number }).IsUnique();

        builder.HasOne(a => a.User).WithMany().HasForeignKey(a => a.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(a => a.Quiz).WithMany().HasForeignKey(a => a.QuizId).OnDelete(DeleteBehavior.Cascade);
    }
}
