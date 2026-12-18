using CodeForge.Domain.Enums;

namespace CodeForge.Application.Comments.Dtos;

/// <summary>Matches `ProblemComment` in frontend/src/types/api.ts.</summary>
public record ProblemCommentResponse(
    Guid Id,
    Guid ProblemId,
    Guid UserId,
    string UserDisplayName,
    UserRole UserRole,
    string Content,
    DateTime CreatedAt,
    bool CanDelete);
