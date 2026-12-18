using CodeForge.Application.Abstractions;
using CodeForge.Application.Judging;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Submissions;

public class SubmissionJudge(IAppDbContext db, IJudgeClient judge)
{
    public async Task EvaluateAsync(Submission submission, CancellationToken ct)
    {
        var problem = await db.Problems.AsNoTracking().Where(p => p.Id == submission.ProblemId)
            .Select(p => new
            {
                p.TimeLimitMs,
                p.MemoryLimitKb,
                Cases = p.TestCases.OrderBy(t => t.OrderIndex).ThenBy(t => t.Id)
                    .Select(t => new { t.Id, t.OrderIndex, t.Input, t.ExpectedOutput }).ToList(),
            }).SingleAsync(ct);
        submission.TotalCount = problem.Cases.Count;
        if (problem.Cases.Count == 0)
            throw new JudgeUnavailableException();

        var execution = await judge.ExecuteAsync(submission.Language, submission.SourceCode,
            problem.Cases.Select(t => t.Input).ToArray(), problem.TimeLimitMs, problem.MemoryLimitKb, ct);
        if (execution.CompileOutput is { } compileOutput)
        {
            submission.CompileOutput = compileOutput;
            submission.Verdict = Verdict.CE;
            return;
        }
        if (execution.Cases.Count != problem.Cases.Count)
            throw new JudgeUnavailableException();

        var results = new List<SubmissionTestResult>(problem.Cases.Count);
        for (var index = 0; index < problem.Cases.Count; index++)
        {
            var test = problem.Cases[index];
            var result = execution.Cases[index];
            var verdict = OutputComparer.Grade(result, test.ExpectedOutput);

            results.Add(new SubmissionTestResult
            {
                SubmissionId = submission.Id,
                TestCaseId = test.Id,
                OrderIndex = test.OrderIndex,
                Verdict = verdict,
                TimeMs = result.TimeMs,
                MemoryKb = result.MemoryKb,
            });
        }

        submission.Verdict = results.FirstOrDefault(r => r.Verdict != Verdict.AC)?.Verdict ?? Verdict.AC;
        submission.PassedCount = results.Count(r => r.Verdict == Verdict.AC);
        submission.MaxTimeMs = results.Max(r => r.TimeMs);
        submission.MaxMemoryKb = results.Max(r => r.MemoryKb);
        db.SubmissionTestResults.AddRange(results);
    }
}
