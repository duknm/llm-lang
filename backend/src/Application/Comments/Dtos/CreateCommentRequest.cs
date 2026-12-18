namespace CodeForge.Application.Comments.Dtos;

/// <summary>Body of POST /api/problems/{code}/comments: `{ content }` in frontend/src/api/client.ts.</summary>
public record CreateCommentRequest(string? Content);
