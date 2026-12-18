namespace CodeForge.Application.Judging.Dtos;

public record RunCodeResponse(string Verdict, string Stdout, string Stderr, string? CompileOutput, int TimeMs, int MemoryKb);
