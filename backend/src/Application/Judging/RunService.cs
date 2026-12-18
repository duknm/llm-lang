using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Judging.Dtos;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Judging;

public class RunService(IAppDbContext db, ICurrentUser user, IJudgeClient judge)
{
    public async Task<RunCodeResponse> RunAsync(RunCodeRequest request, CancellationToken ct)
    {
        if (user.Id is null)
            throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

        var timeLimitMs = 1000;
        var memoryLimitKb = 262144;
        if (!string.IsNullOrWhiteSpace(request.ProblemCode))
        {
            var code = request.ProblemCode.Trim().ToUpperInvariant();
            var problem = await db.Problems.AsNoTracking().Where(p => p.Code == code)
                .Select(p => new { p.IsPublic, p.OwnerId, p.TimeLimitMs, p.MemoryLimitKb })
                .SingleOrDefaultAsync(ct);
            if (problem is null || (!problem.IsPublic && !user.CanEdit(problem.OwnerId)))
                throw new NotFoundException(ErrorMessages.ProblemNotFound);

            timeLimitMs = problem.TimeLimitMs;
            memoryLimitKb = problem.MemoryLimitKb;
        }

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(15));

        try
        {
            var execution = await judge.ExecuteAsync(request.Language!.Value, request.SourceCode,
                [request.Input ?? string.Empty], timeLimitMs, memoryLimitKb, deadline.Token);
            if (execution.CompileOutput is { } compileOutput)
                return new RunCodeResponse("CE", "", "", compileOutput, 0, 0);

            if (execution.Cases.Count != 1)
                throw new JudgeUnavailableException();

            var result = execution.Cases[0];
            var verdict = result.Verdict switch
            {
                Verdict.AC => "OK",
                Verdict.TLE => "TLE",
                Verdict.MLE or Verdict.RE => "RE",
                _ => throw new JudgeUnavailableException(),
            };
            var stderr = result.Verdict == Verdict.MLE ? "Chương trình vượt giới hạn bộ nhớ." : result.Stderr;
            return new RunCodeResponse(verdict, result.Stdout, stderr, null, result.TimeMs, result.MemoryKb);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new JudgeUnavailableException();
        }
    }
}
