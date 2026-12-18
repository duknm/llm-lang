using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Courses;
using CodeForge.Application.Problems.Dtos;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Problems;

/// <summary>Read-only problem endpoints for learners and guests. Never returns hidden tests.</summary>
public class ProblemService(IAppDbContext db, ICurrentUser currentUser)
{
    public async Task<PagedResult<ProblemListItem>> GetPublicAsync(ProblemQuery query, CancellationToken ct)
    {
        var solvedIds = CourseOutline.SolvedProblemIds(db, currentUser.Id);

        var problems = db.Problems.AsNoTracking().Where(p => p.IsPublic);

        if (query.Difficulty is { } difficulty)
            problems = problems.Where(p => p.Difficulty == difficulty);

        if (!string.IsNullOrWhiteSpace(query.Tag))
        {
            // Exact match: the frontend sends tags from a fixed list.
            var tag = query.Tag.Trim();
            problems = problems.Where(p => p.Tags.Contains(tag));
        }

        if (!string.IsNullOrWhiteSpace(query.Course))
        {
            var courseSlug = query.Course.Trim().ToLower();
            problems = problems.Where(p => db.Lessons.Any(l =>
                l.ProblemId == p.Id &&
                l.Chapter.Course.Status == CourseStatus.Published &&
                l.Chapter.Course.Slug.ToLower() == courseSlug));
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim().ToLower();
            problems = problems.Where(p => p.Code.ToLower().Contains(search) || p.Title.ToLower().Contains(search));
        }

        var status = query.Status?.Trim().ToLowerInvariant();
        if (status == "solved")
            problems = problems.Where(p => solvedIds.Contains(p.Id));
        else if (status == "unsolved")
            problems = problems.Where(p => !solvedIds.Contains(p.Id));

        var page = query.SafePage;
        var pageSize = query.SafePageSize;
        var total = await problems.CountAsync(ct);
        var items = await problems
            .OrderBy(p => p.CreatedAt).ThenBy(p => p.Code)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new ProblemListItem
            {
                Id = p.Id,
                OwnerId = p.OwnerId,
                OwnerName = p.Owner.DisplayName,
                Code = p.Code,
                Title = p.Title,
                Difficulty = p.Difficulty,
                TimeLimitMs = p.TimeLimitMs,
                MemoryLimitKb = p.MemoryLimitKb,
                Tags = p.Tags,
                IsPublic = p.IsPublic,
                IsSolved = solvedIds.Contains(p.Id),
            })
            .ToListAsync(ct);

        var itemIds = items.Select(i => i.Id).ToList();
        var linkedCourses = await db.Lessons.AsNoTracking()
            .Where(l => l.ProblemId != null && itemIds.Contains(l.ProblemId.Value) && l.Chapter.Course.Status == CourseStatus.Published)
            .OrderBy(l => l.Chapter.Course.OrderIndex).ThenBy(l => l.Chapter.OrderIndex).ThenBy(l => l.OrderIndex)
            .Select(l => new
            {
                ProblemId = l.ProblemId!.Value,
                CourseSlug = l.Chapter.Course.Slug,
                CourseTitle = l.Chapter.Course.Title,
            })
            .ToListAsync(ct);

        var courseByProblemId = linkedCourses
            .GroupBy(x => x.ProblemId)
            .ToDictionary(g => g.Key, g => g.First());

        var enrichedItems = items
            .Select(item => courseByProblemId.TryGetValue(item.Id, out var c)
                ? item with { CourseSlug = c.CourseSlug, CourseTitle = c.CourseTitle }
                : item)
            .ToList();

        return new PagedResult<ProblemListItem>(enrichedItems, total, page, pageSize);
    }

    /// <summary>
    /// Hidden problems are visible only to their owner and Admin; everyone else gets 404.
    /// lessonId picks which lesson to show as context when the problem is attached to several lessons.
    /// </summary>
    public async Task<ProblemDetailResponse> GetByCodeAsync(string code, Guid? lessonId, CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var normalizedCode = code.Trim().ToUpperInvariant();
        var solvedIds = CourseOutline.SolvedProblemIds(db, userId);

        var problem = await db.Problems.AsNoTracking()
            .Where(p => p.Code.ToUpper() == normalizedCode)
            .Select(p => new ProblemDetailResponse
            {
                Id = p.Id,
                OwnerId = p.OwnerId,
                OwnerName = p.Owner.DisplayName,
                Code = p.Code,
                Title = p.Title,
                Difficulty = p.Difficulty,
                TimeLimitMs = p.TimeLimitMs,
                MemoryLimitKb = p.MemoryLimitKb,
                Tags = p.Tags,
                IsPublic = p.IsPublic,
                IsSolved = solvedIds.Contains(p.Id),
                StatementMarkdown = p.StatementMarkdown,
                HasEditorial = p.EditorialMarkdown != null && p.EditorialMarkdown.Trim() != "",
                CommentCount = db.ProblemComments.Count(c => c.ProblemId == p.Id),
            })
            .FirstOrDefaultAsync(ct);

        if (problem is null || (!problem.IsPublic && !currentUser.CanEdit(problem.OwnerId)))
            throw new NotFoundException(ErrorMessages.ProblemNotFound);

        var samples = await db.TestCases.AsNoTracking()
            .Where(t => t.ProblemId == problem.Id && t.IsSample)
            .OrderBy(t => t.OrderIndex)
            .Select(t => new TestCaseResponse(t.Id, t.ProblemId, t.Input, t.ExpectedOutput, t.IsSample, t.OrderIndex))
            .ToListAsync(ct);

        return problem with
        {
            SampleTestCases = samples,
            LinkedLessonContext = await GetLinkedLessonAsync(problem.Id, lessonId, ct),
        };
    }

    /// <summary>
    /// The editorial unlocks after the viewer's own finished AC submission; the owner and Admin can always read it.
    /// A problem without an editorial is 404 before any permission check, since hasEditorial is already public.
    /// </summary>
    public async Task<ProblemEditorialResponse> GetEditorialAsync(string code, CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var normalizedCode = code.Trim().ToUpperInvariant();
        var solvedIds = CourseOutline.SolvedProblemIds(db, userId);

        var problem = await db.Problems.AsNoTracking()
            .Where(p => p.Code.ToUpper() == normalizedCode)
            .Select(p => new
            {
                p.Code,
                p.OwnerId,
                p.IsPublic,
                p.EditorialMarkdown,
                // Same expression as HasEditorial in the problem detail, so both always agree.
                HasEditorial = p.EditorialMarkdown != null && p.EditorialMarkdown.Trim() != "",
                IsSolved = solvedIds.Contains(p.Id),
            })
            .FirstOrDefaultAsync(ct);

        var canEdit = problem is not null && currentUser.CanEdit(problem.OwnerId);
        if (problem is null || (!problem.IsPublic && !canEdit))
            throw new NotFoundException(ErrorMessages.ProblemNotFound);
        if (!problem.HasEditorial)
            throw new NotFoundException(ErrorMessages.EditorialNotFound);
        if (!canEdit && !problem.IsSolved)
            throw new ForbiddenException(ErrorMessages.EditorialLocked);

        return new ProblemEditorialResponse(problem.Code, problem.EditorialMarkdown!.Trim());
    }

    private async Task<LinkedLessonContextResponse?> GetLinkedLessonAsync(Guid problemId, Guid? preferredLessonId, CancellationToken ct)
    {
        var candidates = await db.Lessons.AsNoTracking()
            .Where(l => l.ProblemId == problemId)
            .OrderBy(l => l.Chapter.Course.OrderIndex).ThenBy(l => l.Chapter.OrderIndex).ThenBy(l => l.OrderIndex)
            .Select(l => new
            {
                l.Id,
                l.Title,
                l.ProblemId,
                l.Chapter.CourseId,
                CourseSlug = l.Chapter.Course.Slug,
                CourseTitle = l.Chapter.Course.Title,
                CourseStatus = l.Chapter.Course.Status,
                CourseOwnerId = l.Chapter.Course.OwnerId,
            })
            .ToListAsync(ct);

        var chosen = candidates.FirstOrDefault(l => l.Id == preferredLessonId)
            ?? candidates.FirstOrDefault(l => l.CourseStatus == CourseStatus.Published);

        if (chosen is null || (chosen.CourseStatus != CourseStatus.Published && !currentUser.CanEdit(chosen.CourseOwnerId)))
            return null;

        var outline = await CourseOutline.GetLessonsAsync(db, chosen.CourseId, ct);
        var completed = await CourseOutline.GetCompletedLessonIdsAsync(db, currentUser.Id, [(chosen.Id, chosen.ProblemId)], ct);
        var neighbours = CourseOutline.FindNeighbours(outline, chosen.Id);

        return new LinkedLessonContextResponse
        {
            CourseId = chosen.CourseId,
            CourseSlug = chosen.CourseSlug,
            CourseTitle = chosen.CourseTitle,
            LessonId = chosen.Id,
            LessonTitle = chosen.Title,
            LessonPosition = neighbours.Position,
            TotalCourseLessons = neighbours.Total,
            IsLessonCompleted = completed.Contains(chosen.Id),
            PrevLessonId = neighbours.Previous?.Id,
            PrevLessonTitle = neighbours.Previous?.Title,
            NextLessonId = neighbours.Next?.Id,
            NextLessonTitle = neighbours.Next?.Title,
        };
    }
}
