// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class WordListConfiguration : IEntityTypeConfiguration<WordList>
{
    public void Configure(EntityTypeBuilder<WordList> builder)
    {
        builder.Property(l => l.Code).HasMaxLength(50);
        builder.Property(l => l.Name).HasMaxLength(200);
        builder.Property(l => l.Description).HasMaxLength(1000);
        builder.HasIndex(l => l.Code).IsUnique();

        builder.HasOne(l => l.Language).WithMany().HasForeignKey(l => l.LanguageId).OnDelete(DeleteBehavior.Restrict);
    }
}
