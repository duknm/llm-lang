namespace CodeForge.Application.Judging;

public record JudgeExecution(string? CompileOutput, IReadOnlyList<JudgeCaseResult> Cases);
