using System.IO.Compression;
using System.Text;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Problems;

namespace CodeForge.Application.Tests.Problems;

public class TestZipReaderTests
{
    [Fact]
    public void Read_ThrowsBadRequest_WhenZipIsEmpty()
    {
        Assert.Throws<BadRequestException>(() => Read());
    }

    [Fact]
    public void Read_ThrowsBadRequest_WhenEveryInputLacksAnOutput()
    {
        Assert.Throws<BadRequestException>(() => Read(("1.in", "1 2"), ("2.in", "3 4")));
    }

    [Fact]
    public void Read_SkipsInputWithoutOutput()
    {
        var tests = Read(("1.in", "1 2"), ("1.out", "3"), ("2.in", "5 6"));

        Assert.Equal(new ImportedTest("1 2", "3"), Assert.Single(tests));
    }

    [Fact]
    public void Read_SortsNumericNamesNaturally()
    {
        var files = Enumerable.Range(1, 10).Reverse()
            .SelectMany(n => new[] { ($"{n}.in", $"in{n}"), ($"{n}.out", $"out{n}") }).ToArray();

        var tests = Read(files);

        Assert.Equal(Enumerable.Range(1, 10).Select(n => $"in{n}"), tests.Select(t => t.Input));
        Assert.Equal(Enumerable.Range(1, 10).Select(n => $"out{n}"), tests.Select(t => t.ExpectedOutput));
    }

    [Fact]
    public void Read_IgnoresFoldersAndAcceptsAnsFiles()
    {
        var tests = Read(("tests/a10.in", "x"), ("tests/a10.ans", "y"), ("other/a2.in", "p"), ("a2.out", "q"));

        Assert.Equal(["p", "x"], tests.Select(t => t.Input));
        Assert.Equal(["q", "y"], tests.Select(t => t.ExpectedOutput));
    }

    [Fact]
    public void Read_ConvertsCrLfAndTrimsTrailingWhitespace()
    {
        var test = Assert.Single(Read(("1.in", "\uFEFF3\r\n1 2 3\r\n\r\n"), ("1.out", "6  \r\n")));

        Assert.Equal("3\n1 2 3", test.Input);
        Assert.Equal("6", test.ExpectedOutput);
    }

    [Fact]
    public void Read_IgnoresMacOsMetadata()
    {
        var tests = Read(("1.in", "a"), ("1.out", "b"), ("__MACOSX/._1.in", "junk"), ("__MACOSX/._1.out", "junk"),
            ("._2.in", "junk"), ("._2.out", "junk"));

        Assert.Single(tests);
    }

    [Fact]
    public void Read_ThrowsBadRequest_WhenSameNameAppearsInTwoFolders()
    {
        Assert.Throws<BadRequestException>(() => Read(("a/1.in", "x"), ("b/1.in", "y"), ("1.out", "z")));
    }

    [Fact]
    public void Read_ThrowsBadRequest_WhenMoreThan100Tests()
    {
        var files = Enumerable.Range(1, TestZipReader.MaxTests + 1)
            .SelectMany(n => new[] { ($"{n}.in", "1"), ($"{n}.out", "1") }).ToArray();

        Assert.Throws<BadRequestException>(() => Read(files));
    }

    [Fact]
    public void Read_ThrowsBadRequest_WhenUncompressedSizeExceeds20Mb()
    {
        var huge = new string('0', (int)TestZipReader.MaxUncompressedBytes / 2 + 1);

        Assert.Throws<BadRequestException>(() => Read(("1.in", huge), ("1.out", huge)));
    }

    [Fact]
    public void Read_ThrowsBadRequest_WhenFileIsNotZip()
    {
        Assert.Throws<BadRequestException>(() =>
            TestZipReader.Read("tests.zip", new MemoryStream(Encoding.UTF8.GetBytes("not a zip"))));
        Assert.Throws<BadRequestException>(() =>
            TestZipReader.Read("tests.rar", Zip(("1.in", "1"), ("1.out", "1"))));
    }

    [Fact]
    public void Read_ThrowsBadRequest_WhenFileExceeds10Mb()
    {
        var oversized = new MemoryStream(new byte[TestZipReader.MaxFileBytes + 1]);

        Assert.Throws<BadRequestException>(() => TestZipReader.Read("tests.zip", oversized));
    }

    private static IReadOnlyList<ImportedTest> Read(params (string Path, string Content)[] files) =>
        TestZipReader.Read("tests.zip", Zip(files));

    public static MemoryStream Zip(params (string Path, string Content)[] files)
    {
        var stream = new MemoryStream();
        using (var archive = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach (var (path, content) in files)
            {
                using var writer = new StreamWriter(archive.CreateEntry(path).Open(), new UTF8Encoding(false));
                writer.Write(content);
            }
        }
        stream.Position = 0;
        return stream;
    }
}
