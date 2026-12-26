// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thêm độ dài tên dạng chữ, mã và font của dạng thứ hai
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
        builder.Property(l => l.TextName).HasMaxLength(100);
        builder.Property(l => l.TextAltName).HasMaxLength(100);
        builder.Property(l => l.TextAltLang).HasMaxLength(20);
        builder.Property(l => l.TextAltFontFamily).HasMaxLength(300);
        builder.HasIndex(l => l.Code).IsUnique();
    }
}
