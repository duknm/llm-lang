// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Abstractions;
using Llm.Domain.Enums;

namespace Llm.Application.Tests.TestSupport;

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
