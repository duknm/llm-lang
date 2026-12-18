using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.Text;
using CodeForge.Application.Abstractions;
using CodeForge.Application.Judging;
using CodeForge.Domain.Enums;
using Microsoft.Extensions.Logging;

namespace CodeForge.Infrastructure.Judging;

/// <summary>
/// Executes learner submissions using compilers/runtimes installed locally in the host container
/// (for platforms without Docker-socket access such as Hugging Face Spaces).
/// </summary>
public sealed class LocalProcessJudgeClient(ILogger<LocalProcessJudgeClient> logger) : IJudgeClient, IDisposable
{
    private const int OutputLimit = 1024 * 1024;
    private const int MaxMemoryKb = 256 * 1024;
    private const string MetricsMarker = "\n__CODEFORGE_METRICS__ ";
    private const string CleanPath = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
    private readonly SemaphoreSlim slots = new(2, 2);

    private static readonly string ExecutionScript = """
        started=$(date +%s%N)
        limit="$1"
        shift
        ulimit -f 16384 2>/dev/null || true
        if [ -x /usr/bin/time ]; then
          memfile=$(mktemp)
          timeout --kill-after=0.2s "$limit" /usr/bin/time -q -f "%M" -o "$memfile" "$@"
          result=$?
          bytes=$(tr -dc '0-9' < "$memfile" 2>/dev/null)
          rm -f "$memfile"
        else
          timeout --kill-after=0.2s "$limit" "$@"
          result=$?
          bytes=0
        fi
        ended=$(date +%s%N)
        [ -z "$bytes" ] && bytes=0
        printf '\n__CODEFORGE_METRICS__ %s %s\n' "$(((ended-started)/1000000))" "$bytes" >&2
        exit "$result"
        """.ReplaceLineEndings("\n");

    public async Task<JudgeExecution> ExecuteAsync(
        ProgrammingLanguage language,
        string sourceCode,
        IReadOnlyList<string> inputs,
        int timeLimitMs,
        int memoryLimitKb,
        CancellationToken ct)
    {
        var program = language switch
        {
            ProgrammingLanguage.C => new ProgramSpec(
                "main.c",
                "gcc -O2 -std=c17 main.c -lm -o program",
                ["./program"]),
            ProgrammingLanguage.Cpp => new ProgramSpec(
                "main.cpp",
                "g++ -O2 -std=c++17 main.cpp -o program",
                ["./program"]),
            ProgrammingLanguage.Python => new ProgramSpec(
                "main.py",
                "python3 -m py_compile main.py",
                ["python3", "-I", "-B", "main.py"]),
            ProgrammingLanguage.Java => new ProgramSpec(
                "Main.java",
                "javac -J-Xmx192m -J-XX:ActiveProcessorCount=1 Main.java",
                ["java", "-XX:ActiveProcessorCount=1", "-XX:+ExitOnOutOfMemoryError", "-cp", ".", "Main"]),
            _ => throw new JudgeUnavailableException(),
        };

        await slots.WaitAsync(ct);
        var workDir = Path.Combine(Path.GetTempPath(), $"codeforge-local-judge-{Guid.NewGuid():N}");
        Directory.CreateDirectory(workDir);

        try
        {
            var sourcePath = Path.Combine(workDir, program.Filename);
            await File.WriteAllTextAsync(sourcePath, sourceCode, new UTF8Encoding(false), ct);

            var compileCmd = $"ulimit -f 65536 2>/dev/null || true; exec timeout --kill-after=0.2s 10s {program.CompileCommand}";
            var compilation = await RunShellAsync(workDir, ["-c", compileCmd], null, TimeSpan.FromSeconds(14), ct);
            if (compilation.ExitCode != 0 || compilation.OutputExceeded)
            {
                var diagnostics = (compilation.Stderr + compilation.Stdout).Trim();
                if (diagnostics.Length == 0)
                    diagnostics = "Không thể biên dịch mã nguồn trong giới hạn chấm.";
                return new JudgeExecution(diagnostics[..Math.Min(16384, diagnostics.Length)], []);
            }

            var results = new List<JudgeCaseResult>(inputs.Count);
            var limitMs = Math.Clamp(timeLimitMs, 1, 10000);
            var limitKb = Math.Clamp(memoryLimitKb, 6144, MaxMemoryKb);
            var limit = (limitMs / 1000.0).ToString("0.###", CultureInfo.InvariantCulture) + "s";

            var command = program.Command;
            if (language == ProgrammingLanguage.Java)
            {
                var heapKb = Math.Min(192 * 1024, limitKb * 3 / 4);
                command = [command[0], $"-Xmx{heapKb}k", .. command.Skip(1)];
            }

            foreach (var input in inputs)
            {
                var run = await RunShellAsync(
                    workDir,
                    ["-c", ExecutionScript, "judge", limit, .. command],
                    input,
                    TimeSpan.FromMilliseconds(limitMs + 5000),
                    ct);

                var (stderr, timeMs, memoryKb) = ExtractMetrics(run.Stderr);
                var verdict = run.ExitCode switch
                {
                    124 => Verdict.TLE,
                    137 when timeMs >= limitMs => Verdict.TLE,
                    137 => Verdict.MLE,
                    _ when memoryKb > limitKb => Verdict.MLE,
                    _ when language == ProgrammingLanguage.Java && run.ExitCode == 3 &&
                        run.Stdout.Contains("OutOfMemoryError", StringComparison.Ordinal) => Verdict.MLE,
                    0 when !run.OutputExceeded => Verdict.AC,
                    _ => Verdict.RE,
                };

                if (run.OutputExceeded)
                    stderr = "Đầu ra vượt giới hạn 1 MB.";
                if (verdict == Verdict.MLE && memoryKb == 0)
                    memoryKb = limitKb;
                if (verdict == Verdict.TLE && timeMs == 0)
                    timeMs = limitMs;

                results.Add(new JudgeCaseResult(verdict, run.Stdout, stderr, timeMs, memoryKb));
            }

            return new JudgeExecution(null, results);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new JudgeUnavailableException();
        }
        catch (Win32Exception exception)
        {
            logger.LogWarning(exception, "Could not launch local compiler/runtime for code judging.");
            throw new JudgeUnavailableException();
        }
        finally
        {
            try
            {
                if (Directory.Exists(workDir))
                    Directory.Delete(workDir, recursive: true);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                logger.LogWarning(ex, "Could not clean up temporary judge workspace {WorkDir}.", workDir);
            }
            slots.Release();
        }
    }

    private static async Task<ShellResult> RunShellAsync(
        string workDir,
        IReadOnlyList<string> shArguments,
        string? input,
        TimeSpan timeout,
        CancellationToken ct)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(timeout);

        // Run under `env -i` so learner submissions cannot read ConnectionStrings or JWT secrets.
        var startInfo = new ProcessStartInfo("env")
        {
            WorkingDirectory = workDir,
            UseShellExecute = false,
            RedirectStandardInput = input is not null,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
            StandardInputEncoding = input is null ? null : new UTF8Encoding(false),
        };
        startInfo.ArgumentList.Add("-i");
        startInfo.ArgumentList.Add($"PATH={CleanPath}");
        startInfo.ArgumentList.Add($"HOME={workDir}");
        startInfo.ArgumentList.Add($"TMPDIR={workDir}");
        startInfo.ArgumentList.Add("LC_ALL=C.UTF-8");
        startInfo.ArgumentList.Add("/bin/sh");
        foreach (var arg in shArguments)
            startInfo.ArgumentList.Add(arg);

        using var process = Process.Start(startInfo) ?? throw new JudgeUnavailableException();
        var stdout = ReadBoundedAsync(process.StandardOutput.BaseStream, deadline.Token);
        var stderr = ReadBoundedAsync(process.StandardError.BaseStream, deadline.Token);
        var writing = input is null ? Task.CompletedTask : WriteInputAsync(process, input, deadline.Token);

        try
        {
            await Task.WhenAll(process.WaitForExitAsync(deadline.Token), stdout, stderr, writing)
                .WaitAsync(deadline.Token);
        }
        finally
        {
            if (!process.HasExited)
                process.Kill(entireProcessTree: true);
        }

        return new ShellResult(
            process.ExitCode,
            stdout.Result.Text,
            stderr.Result.Text,
            stdout.Result.Exceeded || stderr.Result.Exceeded);
    }

    private static async Task WriteInputAsync(Process process, string input, CancellationToken ct)
    {
        try
        {
            await process.StandardInput.WriteAsync(input.AsMemory(), ct);
            await process.StandardInput.FlushAsync(ct);
        }
        catch (IOException)
        {
            // Program may exit before consuming all input.
        }
        finally
        {
            try { process.StandardInput.Close(); }
            catch (IOException) { }
        }
    }

    private static async Task<(string Text, bool Exceeded)> ReadBoundedAsync(Stream stream, CancellationToken ct)
    {
        using var captured = new MemoryStream();
        var buffer = new byte[8192];
        var exceeded = false;
        int read;
        while ((read = await stream.ReadAsync(buffer, ct)) > 0)
        {
            var available = (int)Math.Min(read, OutputLimit - captured.Length);
            captured.Write(buffer, 0, available);
            exceeded |= read > available;
        }
        return (Encoding.UTF8.GetString(captured.GetBuffer(), 0, (int)captured.Length), exceeded);
    }

    private static (string Stderr, int TimeMs, int MemoryKb) ExtractMetrics(string stderr)
    {
        var start = stderr.LastIndexOf(MetricsMarker, StringComparison.Ordinal);
        if (start < 0)
            return (stderr, 0, 0);
        var metrics = stderr[(start + MetricsMarker.Length)..].Trim().Split(' ');
        if (metrics.Length != 2 || !int.TryParse(metrics[0], out var time) || !int.TryParse(metrics[1], out var memory))
            return (stderr, 0, 0);
        return (stderr[..start], Math.Max(0, time), Math.Clamp(memory, 0, MaxMemoryKb));
    }

    public void Dispose() => slots.Dispose();

    private sealed record ProgramSpec(string Filename, string CompileCommand, string[] Command);
    private sealed record ShellResult(int ExitCode, string Stdout, string Stderr, bool OutputExceeded);
}
