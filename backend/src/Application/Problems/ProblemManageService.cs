using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Judging;
using CodeForge.Application.Problems.Dtos;
using CodeForge.Application.Submissions.Dtos;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Problems;

/// <summary>Problem management for Author (own problems) and Admin (all problems). Returns hidden tests.</summary>
public class ProblemManageService(IAppDbContext db, ICurrentUser user, IJudgeClient judge)
{
    private const string DuplicateCode = "Mã bài tập đã được sử dụng.";

    public async Task<IReadOnlyList<ManageProblemDetailResponse>> ListAsync(CancellationToken ct)
    {
        var userId = user.RequireEditor();
        var isAdmin = user.IsAdmin;
        return await db.Problems.AsNoTracking().Where(p => isAdmin || p.OwnerId == userId)
            .OrderBy(p => p.CreatedAt).ThenBy(p => p.Code)
            .Select(p => new ManageProblemDetailResponse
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
                StatementMarkdown = p.StatementMarkdown,
                HasEditorial = p.EditorialMarkdown != null && p.EditorialMarkdown.Trim() != "",
                EditorialMarkdown = p.EditorialMarkdown,
                CommentCount = db.ProblemComments.Count(c => c.ProblemId == p.Id),
                SampleTestCases = p.TestCases.Where(t => t.IsSample).OrderBy(t => t.OrderIndex)
                    .Select(t => new TestCaseResponse(t.Id, t.ProblemId, t.Input, t.ExpectedOutput, t.IsSample, t.OrderIndex))
                    .ToList(),
                AllTestCases = p.TestCases.OrderBy(t => t.OrderIndex)
                    .Select(t => new TestCaseResponse(t.Id, t.ProblemId, t.Input, t.ExpectedOutput, t.IsSample, t.OrderIndex))
                    .ToList(),
            })
            .ToListAsync(ct);
    }

    public async Task<Guid> SaveAsync(Guid? id, UpsertProblemRequest request, CancellationToken ct)
    {
        var editorId = user.RequireEditor();
        var problem = id is { } problemId ? await FindProblemAsync(problemId, ct) : new Problem { OwnerId = editorId };
        var code = request.Code.Trim().ToUpperInvariant();
        if (await CodeExistsAsync(code, problem.Id, ct))
            throw new ConflictException(DuplicateCode);

        problem.Code = code;
        problem.Title = request.Title.Trim();
        problem.StatementMarkdown = request.StatementMarkdown;
        if (request.EditorialMarkdown is not null)
            problem.EditorialMarkdown = request.EditorialMarkdown;
        problem.Difficulty = request.Difficulty!.Value;
        problem.TimeLimitMs = request.TimeLimitMs;
        problem.MemoryLimitKb = request.MemoryLimitKb;
        problem.Tags = (request.Tags ?? []).Select(tag => tag.Trim()).Distinct().ToList();
        problem.IsPublic = request.IsPublic;
        if (id is null)
            db.Problems.Add(problem);

        // The editor sends the whole test list on every save. Replacing an unchanged list would give the tests
        // new ids and drop the per-test results of old submissions, so only replace when something differs.
        if (request.TestCases is { } requested)
        {
            var tests = requested.Select((t, index) => new TestCase
            {
                ProblemId = problem.Id,
                Input = TestZipReader.NormalizeText(t.Input ?? string.Empty),
                ExpectedOutput = TestZipReader.NormalizeText(t.ExpectedOutput ?? string.Empty),
                IsSample = t.IsSample,
                OrderIndex = index + 1,
            }).ToList();
            var current = await LoadTestsAsync(problem.Id, ct);
            if (!current.Select(CompareKey).SequenceEqual(tests.Select(CompareKey)))
                ReplaceTests(current, tests);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            if (await CodeExistsAsync(code, problem.Id, ct))
                throw new ConflictException(DuplicateCode);
            throw;
        }
        return problem.Id;
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var problem = await FindProblemAsync(id, ct);

        var lessonTitle = await db.Lessons.Where(l => l.ProblemId == id).Select(l => l.Title).FirstOrDefaultAsync(ct);
        if (lessonTitle is not null)
            throw new ConflictException(
                $"Bài tập đang được dùng trong bài học \"{lessonTitle}\". Hãy gỡ bài tập khỏi bài học trước khi xóa.");
        if (await db.Submissions.AnyAsync(s => s.ProblemId == id, ct))
            throw new ConflictException("Bài tập đã có bài nộp nên không thể xóa. Hãy chuyển bài tập sang ẩn.");

        db.Problems.Remove(problem);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Replaces every test of the problem with the pairs found in the .zip. The first test becomes the sample.</summary>
    public async Task<ImportTestsResponse> ImportTestsAsync(Guid id, string? fileName, Stream content, CancellationToken ct)
    {
        user.RequireEditor();
        await FindProblemAsync(id, ct);
        var tests = TestZipReader.Read(fileName, content);

        ReplaceTests(await LoadTestsAsync(id, ct), tests.Select((t, index) => new TestCase
        {
            ProblemId = id,
            Input = t.Input,
            ExpectedOutput = t.ExpectedOutput,
            IsSample = index == 0,
            OrderIndex = index + 1,
        }));
        await db.SaveChangesAsync(ct);
        return new ImportTestsResponse(tests.Count);
    }

    /// <summary>Runs a reference solution on every test (hidden ones included). Nothing is saved.</summary>
    public async Task<ValidateSolutionResponse> ValidateAsync(Guid id, ValidateSolutionRequest request, CancellationToken ct)
    {
        user.RequireEditor();
        var problem = await db.Problems.AsNoTracking().Where(p => p.Id == id)
            .Select(p => new
            {
                p.OwnerId,
                p.TimeLimitMs,
                p.MemoryLimitKb,
                Cases = p.TestCases.OrderBy(t => t.OrderIndex).ThenBy(t => t.Id)
                    .Select(t => new { t.Id, t.OrderIndex, t.IsSample, t.Input, t.ExpectedOutput }).ToList(),
            })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.ProblemNotFound);
        user.EnsureCanEdit(problem.OwnerId);
        if (problem.Cases.Count == 0)
            throw new BadRequestException("Bài tập chưa có bộ test để chấm.");

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromMinutes(4));
        JudgeExecution execution;
        try
        {
            execution = await judge.ExecuteAsync(request.Language!.Value, request.SourceCode,
                problem.Cases.Select(t => t.Input).ToArray(), problem.TimeLimitMs, problem.MemoryLimitKb, deadline.Token);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new JudgeUnavailableException();
        }

        if (execution.CompileOutput is { } compileOutput)
            return new ValidateSolutionResponse(false, Verdict.CE, 0, problem.Cases.Count, compileOutput, []);
        if (execution.Cases.Count != problem.Cases.Count)
            throw new JudgeUnavailableException();

        var results = problem.Cases.Select((test, index) =>
        {
            var result = execution.Cases[index];
            return new SubmissionTestResultResponse(Guid.NewGuid(), Guid.Empty, test.Id, test.OrderIndex, test.IsSample,
                OutputComparer.Grade(result, test.ExpectedOutput), result.TimeMs, result.MemoryKb);
        }).ToList();
        var verdict = results.FirstOrDefault(r => r.Verdict != Verdict.AC)?.Verdict ?? Verdict.AC;
        return new ValidateSolutionResponse(verdict == Verdict.AC, verdict,
            results.Count(r => r.Verdict == Verdict.AC), results.Count, null, results);
    }

    private async Task<Problem> FindProblemAsync(Guid id, CancellationToken ct)
    {
        var problem = await db.Problems.FindAsync([id], ct) ?? throw new NotFoundException(ErrorMessages.ProblemNotFound);
        user.EnsureCanEdit(problem.OwnerId);
        return problem;
    }

    private Task<List<TestCase>> LoadTestsAsync(Guid problemId, CancellationToken ct) =>
        db.TestCases.Where(t => t.ProblemId == problemId).OrderBy(t => t.OrderIndex).ThenBy(t => t.Id).ToListAsync(ct);

    private void ReplaceTests(IEnumerable<TestCase> current, IEnumerable<TestCase> replacement)
    {
        db.TestCases.RemoveRange(current);
        db.TestCases.AddRange(replacement);
    }

    /// <summary>What makes two tests the same, using the same normalization as when tests are saved.</summary>
    private static (string Input, string ExpectedOutput, bool IsSample) CompareKey(TestCase test) =>
        (TestZipReader.NormalizeText(test.Input), TestZipReader.NormalizeText(test.ExpectedOutput), test.IsSample);

    private Task<bool> CodeExistsAsync(string code, Guid excludeId, CancellationToken ct) =>
        db.Problems.AnyAsync(p => p.Code.ToUpper() == code && p.Id != excludeId, ct);
}
