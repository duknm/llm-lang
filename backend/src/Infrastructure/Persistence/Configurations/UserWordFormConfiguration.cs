// LỊCH SỬ THAY ĐỔI
// 2026-12-26: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class UserWordFormConfiguration : IEntityTypeConfiguration<UserWordForm>
{
    public void Configure(EntityTypeBuilder<UserWordForm> builder)
    {
        builder.HasIndex(f => new { f.UserId, f.LanguageId }).IsUnique();

        builder.HasOne(f => f.User).WithMany().HasForeignKey(f => f.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(f => f.Language).WithMany().HasForeignKey(f => f.LanguageId).OnDelete(DeleteBehavior.Restrict);
    }
}
