// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm SessionVersion (mặc định 0 trong DB, concurrency token)
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.Property(u => u.Email).HasMaxLength(256).IsRequired();
        builder.Property(u => u.PasswordHash).IsRequired();
        builder.Property(u => u.DisplayName).HasMaxLength(100).IsRequired();
        builder.HasIndex(u => u.Email).IsUnique();
        // The default lets an API from before this column register users.
        builder.Property(u => u.SessionVersion).HasDefaultValue(0).IsConcurrencyToken();
    }
}
