using CodeForge.Application.Comments.Validators;
using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CodeForge.Infrastructure.Persistence.Configurations;

public class ProblemCommentConfiguration : IEntityTypeConfiguration<ProblemComment>
{
    public void Configure(EntityTypeBuilder<ProblemComment> builder)
    {
        builder.Property(c => c.Content).IsRequired().HasMaxLength(CreateCommentRequestValidator.MaxContentLength);
        // Newest-first listing and per-problem counts; also covers the problem_id foreign key.
        builder.HasIndex(c => new { c.ProblemId, c.CreatedAt });

        builder.HasOne(c => c.Problem).WithMany().HasForeignKey(c => c.ProblemId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(c => c.User).WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
