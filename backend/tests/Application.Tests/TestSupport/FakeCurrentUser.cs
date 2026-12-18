using CodeForge.Application.Abstractions;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Tests.TestSupport;

public class FakeCurrentUser(Guid? id = null, UserRole? role = null) : ICurrentUser
{
    public Guid? Id { get; } = id;
    public UserRole? Role { get; } = role;

    public static FakeCurrentUser Guest => new();
    public static FakeCurrentUser Learner => new(SeedIds.Learner, UserRole.Learner);
    public static FakeCurrentUser Author => new(SeedIds.Author, UserRole.Author);
    public static FakeCurrentUser Author2 => new(SeedIds.Author2, UserRole.Author);
    public static FakeCurrentUser Admin => new(SeedIds.Admin, UserRole.Admin);
}
