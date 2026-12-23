// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class LanguageConfiguration : IEntityTypeConfiguration<Language>
{
    public void Configure(EntityTypeBuilder<Language> builder)
    {
        builder.Property(l => l.Code).HasMaxLength(20);
        builder.Property(l => l.Name).HasMaxLength(100);
        builder.Property(l => l.NativeName).HasMaxLength(100);
        builder.Property(l => l.Direction).HasMaxLength(3);
        builder.Property(l => l.FontFamily).HasMaxLength(300);
        builder.Property(l => l.TtsLocale).HasMaxLength(20);
        builder.HasIndex(l => l.Code).IsUnique();
    }
}
