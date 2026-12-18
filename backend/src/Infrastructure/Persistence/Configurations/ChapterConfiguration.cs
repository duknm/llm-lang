using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CodeForge.Infrastructure.Persistence.Configurations;

public class ChapterConfiguration : IEntityTypeConfiguration<Chapter>
{
    public void Configure(EntityTypeBuilder<Chapter> builder)
    {
        builder.Property(c => c.Title).HasMaxLength(200).IsRequired();
        builder.HasOne(c => c.Course).WithMany(c => c.Chapters).HasForeignKey(c => c.CourseId).OnDelete(DeleteBehavior.Cascade);
    }
}
