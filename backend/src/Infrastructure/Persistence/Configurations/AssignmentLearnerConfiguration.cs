// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class AssignmentLearnerConfiguration : IEntityTypeConfiguration<AssignmentLearner>
{
    public void Configure(EntityTypeBuilder<AssignmentLearner> builder)
    {
        builder.HasIndex(l => new { l.AssignmentId, l.UserId }).IsUnique();

        builder.HasOne(l => l.Assignment).WithMany(a => a.Learners).HasForeignKey(l => l.AssignmentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(l => l.User).WithMany().HasForeignKey(l => l.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
