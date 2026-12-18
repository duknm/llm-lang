using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Comments.Dtos;
using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Comments;

/// <summary>
/// One-level discussion under a problem. Anyone who can see the problem can read; logged-in users can post.
/// A comment can be deleted by its writer or by whoever can edit the problem (its owner or Admin), as in the frontend mock.
/// </summary>
public class CommentService(IAppDbContext db, ICurrentUser currentUser)
{
    public async Task<IReadOnlyList<ProblemCommentResponse>> ListAsync(string code, CancellationToken ct)
    {
        var problem = await FindVisibleProblemAsync(code, ct);
        var userId = currentUser.Id;
        var canModerate = currentUser.CanEdit(problem.OwnerId);

        var comments = await db.ProblemComments.AsNoTracking()
            .Where(c => c.ProblemId == problem.Id)
            .OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.Id)
            .Select(c => new { c.Id, c.UserId, c.User.DisplayName, c.User.Role, c.Content, c.CreatedAt })
            .ToListAsync(ct);

        return comments
            .Select(c => new ProblemCommentResponse(c.Id, problem.Id, c.UserId, c.DisplayName, c.Role, c.Content, c.CreatedAt,
                canModerate || c.UserId == userId))
            .ToList();
    }

    /// <summary>The request is validated before this runs (1–2000 characters after trimming).</summary>
    public async Task<ProblemCommentResponse> CreateAsync(string code, CreateCommentRequest request, CancellationToken ct)
    {
        var userId = RequireUserId();
        var problem = await FindVisibleProblemAsync(code, ct);
        var writer = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.DisplayName, u.Role })
            .FirstOrDefaultAsync(ct)
            ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

        var comment = new ProblemComment { ProblemId = problem.Id, UserId = userId, Content = request.Content!.Trim() };
        db.ProblemComments.Add(comment);
        await db.SaveChangesAsync(ct);

        return new ProblemCommentResponse(comment.Id, problem.Id, userId, writer.DisplayName, writer.Role,
            comment.Content, comment.CreatedAt, CanDelete: true);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var userId = RequireUserId();
        var comment = await db.ProblemComments.FindAsync([id], ct)
            ?? throw new NotFoundException(ErrorMessages.CommentNotFound);
        var problemOwnerId = await db.Problems.Where(p => p.Id == comment.ProblemId).Select(p => p.OwnerId).SingleAsync(ct);
        if (comment.UserId != userId && !currentUser.CanEdit(problemOwnerId))
            throw new ForbiddenException(ErrorMessages.CommentDeleteForbidden);

        db.ProblemComments.Remove(comment);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Hidden problems are visible only to their owner and Admin; everyone else gets 404.</summary>
    private async Task<VisibleProblem> FindVisibleProblemAsync(string code, CancellationToken ct)
    {
        var normalizedCode = code.Trim().ToUpperInvariant();
        var problem = await db.Problems.AsNoTracking()
            .Where(p => p.Code.ToUpper() == normalizedCode)
            .Select(p => new { p.Id, p.OwnerId, p.IsPublic })
            .FirstOrDefaultAsync(ct);
        if (problem is null || (!problem.IsPublic && !currentUser.CanEdit(problem.OwnerId)))
            throw new NotFoundException(ErrorMessages.ProblemNotFound);
        return new VisibleProblem(problem.Id, problem.OwnerId);
    }

    private Guid RequireUserId() =>
        currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

    private sealed record VisibleProblem(Guid Id, Guid OwnerId);
}
