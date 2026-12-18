using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Submissions.Dtos;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Submissions;

public class SubmissionService(IAppDbContext db, ICurrentUser user)
{
    public const string AntiCopyCourseSlug = "luyen-thi-hsg-tin-hoc";

    public async Task<PagedResult<SubmissionSummaryResponse>> ListAsync(SubmissionQuery query, CancellationToken ct)
    {
        var userId = user.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var submissions = ForViewer(userId)
            .Where(row => row.Submission.Problem.IsPublic || row.CanViewDetail);

        if ((query.OnlyMine ? userId : query.User) is { } submitterId)
            submissions = submissions.Where(row => row.Submission.UserId == submitterId);

        if (!string.IsNullOrWhiteSpace(query.Problem))
        {
            var code = query.Problem.Trim().ToUpperInvariant();
            submissions = submissions.Where(row => row.Submission.Problem.Code.ToUpper().Contains(code));
        }

        var page = query.SafePage;
        var pageSize = query.SafePageSize;
        var total = await submissions.CountAsync(ct);
        var offset = (page - 1L) * pageSize;
        if (offset >= total)
            return new PagedResult<SubmissionSummaryResponse>([], total, page, pageSize);

        var items = await submissions
            .OrderByDescending(row => row.Submission.CreatedAt).ThenByDescending(row => row.Submission.Id)
            .Skip((int)offset).Take(pageSize)
            .Select(row => new SubmissionSummaryResponse(
                row.Submission.Id, row.Submission.UserId, row.Submission.User.DisplayName, row.Submission.ProblemId,
                row.Submission.Problem.Code, row.Submission.Problem.Title, row.Submission.Language, row.Submission.Status,
                row.Submission.Verdict, row.Submission.PassedCount, row.Submission.TotalCount, row.Submission.MaxTimeMs,
                row.Submission.MaxMemoryKb, row.Submission.CreatedAt, row.CanViewDetail))
            .ToListAsync(ct);
        return new PagedResult<SubmissionSummaryResponse>(items, total, page, pageSize);
    }

    public async Task<SubmissionCreatedResponse> CreateAsync(CreateSubmissionRequest request, CancellationToken ct)
    {
        var userId = user.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var problem = await db.Problems.AsNoTracking().Where(p => p.Id == request.ProblemId)
            .Select(p => new
            {
                p.IsPublic,
                p.OwnerId,
                p.StatementMarkdown,
                p.EditorialMarkdown,
                TestCount = p.TestCases.Count,
                IsAntiCopyCourse = db.Lessons.Any(l => l.ProblemId == p.Id && l.Chapter.Course.Slug == AntiCopyCourseSlug),
            })
            .SingleOrDefaultAsync(ct);
        if (problem is null || (!problem.IsPublic && !user.CanEdit(problem.OwnerId)))
            throw new NotFoundException(ErrorMessages.ProblemNotFound);
        if (problem.TestCount == 0)
            throw new BadRequestException("Bài tập chưa có bộ test để chấm.");

        if (problem.IsAntiCopyCourse
            && !user.CanEdit(problem.OwnerId)
            && SampleCodeSimilarityChecker.IsTooSimilarToSample(
                request.SourceCode,
                problem.StatementMarkdown,
                problem.EditorialMarkdown))
        {
            throw new BadRequestException(
                "Bài nộp quá giống code mẫu tham khảo của khóa Luyện thi HSG. Hãy tự viết lại lời giải theo cách hiểu của bạn (không sao chép code mẫu).");
        }

        var submission = new Submission
        {
            UserId = userId,
            ProblemId = request.ProblemId,
            Language = request.Language!.Value,
            SourceCode = request.SourceCode,
            Status = SubmissionStatus.Pending,
            TotalCount = problem.TestCount,
        };
        db.Submissions.Add(submission);
        await db.SaveChangesAsync(ct);
        return new SubmissionCreatedResponse(submission.Id, submission.Status);
    }

    public async Task<SubmissionDetailResponse> GetAsync(Guid id, CancellationToken ct)
    {
        var userId = user.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var detail = await ForViewer(userId).Where(row => row.Submission.Id == id && row.CanViewDetail)
            .Select(row => row.Submission)
            .Select(s => new SubmissionDetailResponse(
                s.Id, s.UserId, s.User.DisplayName, s.ProblemId, s.Problem.Code, s.Problem.Title,
                s.Language, s.Status, s.Verdict, s.PassedCount, s.TotalCount, s.MaxTimeMs, s.MaxMemoryKb,
                s.CreatedAt, true, s.SourceCode, s.CompileOutput,
                s.TestResults.OrderBy(r => r.OrderIndex).Select(r => new SubmissionTestResultResponse(
                    r.Id, r.SubmissionId, r.TestCaseId, r.OrderIndex, r.TestCase.IsSample, r.Verdict,
                    r.TimeMs, r.MemoryKb)).ToList()))
            .SingleOrDefaultAsync(ct);
        if (detail is not null)
            return detail;

        if (await db.Submissions.AnyAsync(s => s.Id == id && s.Problem.IsPublic, ct))
            throw new ForbiddenException(ErrorMessages.NoPermission);
        throw new NotFoundException("Không tìm thấy bài nộp.");
    }

    private IQueryable<VisibleSubmission> ForViewer(Guid userId)
    {
        var isAdmin = user.IsAdmin;
        var isAuthor = user.Role == UserRole.Author;
        return db.Submissions.AsNoTracking().Select(s => new VisibleSubmission
        {
            Submission = s,
            CanViewDetail = s.UserId == userId || isAdmin || (isAuthor && s.Problem.OwnerId == userId),
        });
    }

    private sealed class VisibleSubmission
    {
        public required Submission Submission { get; init; }
        public required bool CanViewDetail { get; init; }
    }
}
