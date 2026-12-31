// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class MistakeAnswerConfiguration : IEntityTypeConfiguration<MistakeAnswer>
{
    public void Configure(EntityTypeBuilder<MistakeAnswer> builder)
    {
        // Like QuizAttemptAnswer, whose rows are read together with these.
        builder.Property(a => a.Prompt).HasMaxLength(1000);
        builder.Property(a => a.GivenAnswer).HasMaxLength(300);

        builder.HasIndex(a => new { a.UserId, a.QuestionId });

        builder.HasOne(a => a.User).WithMany().HasForeignKey(a => a.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(a => a.Question).WithMany().HasForeignKey(a => a.QuestionId).OnDelete(DeleteBehavior.Cascade);
    }
}
