// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm WordText
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class QuizAttemptAnswerConfiguration : IEntityTypeConfiguration<QuizAttemptAnswer>
{
    public void Configure(EntityTypeBuilder<QuizAttemptAnswer> builder)
    {
        builder.Property(a => a.Prompt).HasMaxLength(1000);
        builder.Property(a => a.GivenAnswer).HasMaxLength(300);
        builder.Property(a => a.WordText).HasMaxLength(200);

        builder.HasOne(a => a.Attempt).WithMany(a => a.Answers).HasForeignKey(a => a.AttemptId).OnDelete(DeleteBehavior.Cascade);
        // SetNull: deleting a question keeps the history of its answers.
        builder.HasOne(a => a.Question).WithMany().HasForeignKey(a => a.QuestionId).OnDelete(DeleteBehavior.SetNull);
    }
}
