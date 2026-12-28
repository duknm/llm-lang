// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class QuizPassageConfiguration : IEntityTypeConfiguration<QuizPassage>
{
    public void Configure(EntityTypeBuilder<QuizPassage> builder)
    {
        builder.Property(p => p.Title).HasMaxLength(200);
        builder.Property(p => p.Content).HasMaxLength(10_000);
        builder.Property(p => p.Source).HasMaxLength(300);

        builder.HasOne(p => p.Quiz).WithMany().HasForeignKey(p => p.QuizId).OnDelete(DeleteBehavior.Cascade);
    }
}
