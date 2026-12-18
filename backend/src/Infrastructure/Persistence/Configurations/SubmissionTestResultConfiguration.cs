using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CodeForge.Infrastructure.Persistence.Configurations;

public class SubmissionTestResultConfiguration : IEntityTypeConfiguration<SubmissionTestResult>
{
    public void Configure(EntityTypeBuilder<SubmissionTestResult> builder)
    {
        builder.HasOne(r => r.Submission).WithMany(s => s.TestResults).HasForeignKey(r => r.SubmissionId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(r => r.TestCase).WithMany().HasForeignKey(r => r.TestCaseId).OnDelete(DeleteBehavior.Cascade);
    }
}
