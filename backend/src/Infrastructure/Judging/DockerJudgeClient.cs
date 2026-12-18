using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using CodeForge.Application.Abstractions;
using CodeForge.Application.Judging;
using CodeForge.Domain.Enums;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace CodeForge.Infrastructure.Judging;

public sealed class DockerJudgeClient(IConfiguration config, ILogger<DockerJudgeClient> logger) : IJudgeClient, IDisposable
{
    private const int OutputLimit = 1024 * 1024;
    private const int MaxMemoryKb = 256 * 1024;
    private const string MetricsMarker = "\n__CODEFORGE_METRICS__ ";
    private readonly SemaphoreSlim slots = new(2, 2);

    private static readonly string ExecutionScript = """
        started=$(date +%s%N)
        limit="$1"
        shift
        timeout --kill-after=0.2s "$limit" "$@"
        result=$?
        ended=$(date +%s%N)
        bytes=0
        for path in /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory/memory.max_usage_in_bytes; do
          if [ -r "$path" ]; then
            read -r bytes < "$path"
            break
          fi
        done
        printf '\n__CODEFORGE_METRICS__ %s %s\n' "$(((ended-started)/1000000))" "$((bytes/1024))" >&2
        exit "$result"
        """.ReplaceLineEndings("\n");

    public async Task<JudgeExecution> ExecuteAsync(ProgrammingLanguage language, string sourceCode,
        IReadOnlyList<string> inputs, int timeLimitMs, int memoryLimitKb, CancellationToken ct)
    {
        var program = language switch
        {
            ProgrammingLanguage.C => new ProgramSpec("gcc:14", "main.c",
                "gcc -O2 -std=c17 main.c -lm -o program", ["/work/program"]),
            ProgrammingLanguage.Cpp => new ProgramSpec("gcc:14", "main.cpp",
                "g++ -O2 -std=c++17 main.cpp -o program", ["/work/program"]),
            ProgrammingLanguage.Python => new ProgramSpec("python:3.12-slim", "main.py",
                "python3 -m py_compile main.py", ["python3", "-I", "-B", "/work/main.py"]),
            ProgrammingLanguage.Java => new ProgramSpec("eclipse-temurin:21-jdk", "Main.java",
                "javac -J-Xmx192m -J-XX:ActiveProcessorCount=1 Main.java",
                ["java", "-XX:ActiveProcessorCount=1", "-XX:+ExitOnOutOfMemoryError", "-cp", "/work", "Main"]),
            _ => throw new JudgeUnavailableException(),
        };

        await slots.WaitAsync(ct);
        var volume = $"codeforge-work-{Guid.NewGuid():N}";
        try
        {
            using var setup = CancellationTokenSource.CreateLinkedTokenSource(ct);
            setup.CancelAfter(TimeSpan.FromSeconds(5));
            var created = await CommandAsync(["volume", "create", volume], null, setup.Token);
            if (created.ExitCode != 0)
                throw new JudgeUnavailableException();

            var compile = $"umask 022; ulimit -f 32768; cat > {program.Filename} || exit 125; exec timeout --kill-after=0.2s 8s {program.CompileCommand}";
            var compilation = await RunContainerAsync(program.Image, volume, false, MaxMemoryKb,
                ["-c", compile], sourceCode, TimeSpan.FromSeconds(12), ct);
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
                var run = await RunContainerAsync(program.Image, volume, true, limitKb,
                    ["-c", ExecutionScript, "judge", limit, .. command], input,
                    TimeSpan.FromMilliseconds(limitMs + 5000), ct);
                var (stderr, timeMs, memoryKb) = ExtractMetrics(run.Stderr);
                var verdict = run switch
                {
                    { OomKilled: true } => Verdict.MLE,
                    { ExitCode: 124 } => Verdict.TLE,
                    { ExitCode: 137 } when timeMs >= limitMs => Verdict.TLE,
                    { ExitCode: 137 } => Verdict.MLE,
                    _ when language == ProgrammingLanguage.Java && run.ExitCode == 3 &&
                        run.Stdout.StartsWith("Terminating due to java.lang.OutOfMemoryError", StringComparison.Ordinal) => Verdict.MLE,
                    { ExitCode: 0, OutputExceeded: false } => Verdict.AC,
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
            logger.LogWarning(exception, "Could not launch Docker for code judging.");
            throw new JudgeUnavailableException();
        }
        finally
        {
            await CleanupAsync(["volume", "rm", volume], volume);
            slots.Release();
        }
    }

    private async Task<ContainerResult> RunContainerAsync(string image, string volume, bool isTest, int memoryKb,
        IReadOnlyList<string> command, string input, TimeSpan timeout, CancellationToken ct)
    {
        var name = $"codeforge-judge-{Guid.NewGuid():N}";
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(timeout);
        var mount = $"type=volume,source={volume},target=/work,volume-nocopy" + (isTest ? ",readonly" : "");
        var memory = $"{memoryKb}k";
        var user = isTest ? "65534:65534" : "0:0";
        try
        {
            var run = await CommandAsync(
                ["run", "--pull=never", "--name", name, "--interactive", "--network=none", "--cap-drop=ALL",
                 "--security-opt=no-new-privileges", "--read-only", "--pids-limit=64", "--cpus=1",
                 "--log-driver=none", "--memory", memory, "--memory-swap", memory, "--user", user,
                 "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777", "--mount", mount,
                 "--workdir", "/work", "--entrypoint", "/bin/sh", image, .. command], input, deadline.Token);
            var inspected = await CommandAsync(["container", "inspect", "--format={{json .State}}", name], null, deadline.Token);
            if (inspected.ExitCode != 0)
                throw new JudgeUnavailableException();
            using var state = JsonDocument.Parse(inspected.Stdout);
            if (state.RootElement.GetProperty("Status").GetString() != "exited" ||
                !string.IsNullOrEmpty(state.RootElement.GetProperty("Error").GetString()))
                throw new JudgeUnavailableException();

            return new ContainerResult(state.RootElement.GetProperty("ExitCode").GetInt32(),
                state.RootElement.GetProperty("OOMKilled").GetBoolean(), run.Stdout, run.Stderr, run.OutputExceeded);
        }
        finally
        {
            await CleanupAsync(["container", "rm", "--force", name], name);
        }
    }

    private async Task<CommandResult> CommandAsync(IReadOnlyList<string> arguments, string? input, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        var startInfo = new ProcessStartInfo("docker")
        {
            UseShellExecute = false,
            RedirectStandardInput = input is not null,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
            StandardInputEncoding = input is null ? null : new UTF8Encoding(false),
        };
        if (config["Docker:Endpoint"] is { Length: > 0 } endpoint)
        {
            startInfo.ArgumentList.Add("--host");
            startInfo.ArgumentList.Add(endpoint);
        }
        foreach (var argument in arguments)
            startInfo.ArgumentList.Add(argument);

        using var process = Process.Start(startInfo) ?? throw new JudgeUnavailableException();
        var stdout = ReadBoundedAsync(process.StandardOutput.BaseStream, ct);
        var stderr = ReadBoundedAsync(process.StandardError.BaseStream, ct);
        var writing = input is null ? Task.CompletedTask : WriteInputAsync(process, input, ct);
        try
        {
            await Task.WhenAll(process.WaitForExitAsync(ct), stdout, stderr, writing).WaitAsync(ct);
        }
        finally
        {
            if (!process.HasExited)
                process.Kill();
        }

        return new CommandResult(process.ExitCode, stdout.Result.Text, stderr.Result.Text,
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
            // The container may exit without consuming all input.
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

    private async Task CleanupAsync(IReadOnlyList<string> command, string resource)
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(3));
        try
        {
            var result = await CommandAsync(command, null, deadline.Token);
            if (result.ExitCode != 0 && !result.Stderr.Contains("No such ", StringComparison.OrdinalIgnoreCase))
                logger.LogWarning("Could not clean up Docker resource {Resource}.", resource);
        }
        catch (Exception exception) when (exception is OperationCanceledException or Win32Exception or InvalidOperationException)
        {
            logger.LogWarning(exception, "Could not clean up Docker resource {Resource}.", resource);
        }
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

    private sealed record ProgramSpec(string Image, string Filename, string CompileCommand, string[] Command);
    private sealed record CommandResult(int ExitCode, string Stdout, string Stderr, bool OutputExceeded);
    private sealed record ContainerResult(int ExitCode, bool OomKilled, string Stdout, string Stderr, bool OutputExceeded);
}
