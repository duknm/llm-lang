// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class ReviewLogConfiguration : IEntityTypeConfiguration<ReviewLog>
{
    public void Configure(EntityTypeBuilder<ReviewLog> builder)
    {
        builder.HasIndex(l => new { l.ReviewCardId, l.ReviewedAt });

        builder.HasOne(l => l.ReviewCard).WithMany().HasForeignKey(l => l.ReviewCardId).OnDelete(DeleteBehavior.Cascade);
    }
}
