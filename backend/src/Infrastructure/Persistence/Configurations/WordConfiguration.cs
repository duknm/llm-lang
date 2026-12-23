// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using System.Text.Json;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class WordConfiguration : IEntityTypeConfiguration<Word>
{
    public void Configure(EntityTypeBuilder<Word> builder)
    {
        builder.Property(w => w.Text).HasMaxLength(200);
        builder.Property(w => w.TextAlt).HasMaxLength(200);
        builder.Property(w => w.Reading).HasMaxLength(200);
        builder.Property(w => w.MeaningVi).HasMaxLength(1000);
        builder.Property(w => w.Extra)
            .HasColumnType("jsonb")
            .HasConversion(
                extra => ToJson(extra),
                json => JsonSerializer.Deserialize<WordExtra>(json, JsonSerializerOptions.Web)!,
                new ValueComparer<WordExtra>(
                    (a, b) => ToJson(a!) == ToJson(b!),
                    extra => ToJson(extra).GetHashCode(),
                    extra => extra));

        // Null readings and null alternative forms count as equal, so words without them cannot repeat either.
        builder.HasIndex(w => new { w.LanguageId, w.Text, w.Reading, w.TextAlt }).IsUnique().AreNullsDistinct(false);

        builder.HasOne(w => w.Language).WithMany().HasForeignKey(w => w.LanguageId).OnDelete(DeleteBehavior.Restrict);
    }

    private static string ToJson(WordExtra extra) => JsonSerializer.Serialize(extra, JsonSerializerOptions.Web);
}
