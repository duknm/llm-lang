using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CodeForge.Infrastructure.Persistence.Configurations;

public class TestCaseConfiguration : IEntityTypeConfiguration<TestCase>
{
    public void Configure(EntityTypeBuilder<TestCase> builder)
    {
        builder.HasOne(t => t.Problem).WithMany(p => p.TestCases).HasForeignKey(t => t.ProblemId).OnDelete(DeleteBehavior.Cascade);
    }
}
