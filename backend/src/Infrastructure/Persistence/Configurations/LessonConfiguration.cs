using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CodeForge.Infrastructure.Persistence.Configurations;

public class LessonConfiguration : IEntityTypeConfiguration<Lesson>
{
    public void Configure(EntityTypeBuilder<Lesson> builder)
    {
        builder.Property(l => l.Title).HasMaxLength(200).IsRequired();
        builder.Property(l => l.ContentMarkdown).IsRequired();
        builder.Property(l => l.VideoUrl).HasMaxLength(500);

        builder.HasOne(l => l.Chapter).WithMany(c => c.Lessons).HasForeignKey(l => l.ChapterId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(l => l.Problem).WithMany().HasForeignKey(l => l.ProblemId).OnDelete(DeleteBehavior.SetNull);
    }
}
