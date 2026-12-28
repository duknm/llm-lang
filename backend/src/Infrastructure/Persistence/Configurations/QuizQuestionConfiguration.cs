// LỊCH SỬ THAY ĐỔI
// 2026-12-28: câu hỏi có thể thuộc một bài đọc
// 2026-12-23: thêm WordText
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class QuizQuestionConfiguration : IEntityTypeConfiguration<QuizQuestion>
{
    public void Configure(EntityTypeBuilder<QuizQuestion> builder)
    {
        builder.Property(q => q.Prompt).HasMaxLength(1000);
        builder.Property(q => q.AudioText).HasMaxLength(500);
        builder.Property(q => q.Explanation).HasMaxLength(2000);
        builder.Property(q => q.WordText).HasMaxLength(200);

        // Not unique: reordering questions in place would break it halfway through the update.
        builder.HasIndex(q => new { q.QuizId, q.OrderIndex });

        builder.HasOne(q => q.Quiz).WithMany(q => q.Questions).HasForeignKey(q => q.QuizId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(q => q.Passage).WithMany().HasForeignKey(q => q.PassageId).OnDelete(DeleteBehavior.SetNull);
    }
}
