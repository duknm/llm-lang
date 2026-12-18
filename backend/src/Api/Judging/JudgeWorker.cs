using CodeForge.Application.Abstractions;
using CodeForge.Application.Submissions;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Api.Judging;

public class JudgeWorker(IServiceScopeFactory scopes, TimeProvider clock, ILogger<JudgeWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var nextRecoveryAt = DateTime.MinValue;
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
                var now = clock.GetUtcNow().UtcDateTime;
                if (now >= nextRecoveryAt)
                {
                    var cutoff = now.AddMinutes(-5);
                    await db.Submissions
                        .Where(s => s.Status == SubmissionStatus.Judging &&
                            (s.JudgingStartedAt ?? s.CreatedAt) < cutoff)
                        .ExecuteUpdateAsync(update => update
                            .SetProperty(s => s.Status, SubmissionStatus.Done)
                            .SetProperty(s => s.Verdict, Verdict.IE)
                            .SetProperty(s => s.UpdatedAt, now), stoppingToken);
                    nextRecoveryAt = now.AddSeconds(30);
                }

                var id = await db.Submissions.Where(s => s.Status == SubmissionStatus.Pending)
                    .OrderBy(s => s.CreatedAt).ThenBy(s => s.Id)
                    .Select(s => (Guid?)s.Id)
                    .FirstOrDefaultAsync(stoppingToken);
                if (id is { } pendingId)
                {
                    await JudgeAsync(scope.ServiceProvider, db, pendingId, now, stoppingToken);
                    continue;
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Could not process the submission queue.");
            }

            await Task.Delay(TimeSpan.FromSeconds(1), stoppingToken);
        }
    }

    private async Task JudgeAsync(IServiceProvider services, IAppDbContext db, Guid id, DateTime now, CancellationToken ct)
    {
        var claimed = await db.Submissions.Where(s => s.Id == id && s.Status == SubmissionStatus.Pending)
            .ExecuteUpdateAsync(update => update
                .SetProperty(s => s.Status, SubmissionStatus.Judging)
                .SetProperty(s => s.JudgingStartedAt, now)
                .SetProperty(s => s.UpdatedAt, now), ct);
        if (claimed == 0)
            return;

        var submission = await db.Submissions.SingleAsync(s => s.Id == id, ct);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromMinutes(4));
        try
        {
            await services.GetRequiredService<SubmissionJudge>().EvaluateAsync(submission, deadline.Token);
        }
        catch (Exception exception) when (exception is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            logger.LogError(exception, "Judge failed for submission {SubmissionId}.", id);
            submission.TestResults.Clear();
            submission.Verdict = Verdict.IE;
        }

        submission.Status = SubmissionStatus.Done;
        await db.SaveChangesAsync(ct);
    }
}
