// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class WordListEntryConfiguration : IEntityTypeConfiguration<WordListEntry>
{
    public void Configure(EntityTypeBuilder<WordListEntry> builder)
    {
        builder.HasIndex(e => new { e.WordListId, e.WordId }).IsUnique();

        builder.HasOne(e => e.WordList).WithMany(l => l.Entries).HasForeignKey(e => e.WordListId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.Word).WithMany().HasForeignKey(e => e.WordId).OnDelete(DeleteBehavior.Cascade);
    }
}
