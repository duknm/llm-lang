using System.IO.Compression;
using System.Text;
using CodeForge.Application.Common.Exceptions;

namespace CodeForge.Application.Problems;

public record ImportedTest(string Input, string ExpectedOutput);

/// <summary>
/// Reads a test package (.zip with X.in + X.out or X.ans) entirely in memory.
/// Sizes are counted from the bytes actually read, never from the zip headers, so a zip bomb stops at the limit.
/// </summary>
public static class TestZipReader
{
    public const long MaxFileBytes = 10 * 1024 * 1024;
    public const long MaxUncompressedBytes = 20 * 1024 * 1024;
    public const int MaxTests = 100;

    private const string InputExtension = ".in";
    private static readonly string[] OutputExtensions = [".out", ".ans"];

    public static IReadOnlyList<ImportedTest> Read(string? fileName, Stream content)
    {
        if (!string.Equals(Path.GetExtension(fileName), ".zip", StringComparison.OrdinalIgnoreCase))
            throw new BadRequestException("Chỉ nhận file .zip.");

        using var buffer = new MemoryStream();
        CopyLimited(content, buffer, MaxFileBytes, "File .zip tối đa 10 MB.");
        buffer.Position = 0;

        ZipArchive archive;
        try
        {
            archive = new ZipArchive(buffer, ZipArchiveMode.Read);
        }
        catch (InvalidDataException)
        {
            throw new BadRequestException("File tải lên không phải file .zip hợp lệ.");
        }

        using (archive)
        {
            try
            {
                return ReadPairs(archive);
            }
            catch (InvalidDataException)
            {
                throw new BadRequestException("File .zip bị hỏng, không đọc được.");
            }
        }
    }

    private static List<ImportedTest> ReadPairs(ZipArchive archive)
    {
        var inputs = new Dictionary<string, string>(StringComparer.Ordinal);
        var outputs = OutputExtensions.ToDictionary(ext => ext, _ => new Dictionary<string, string>(StringComparer.Ordinal));
        var remaining = MaxUncompressedBytes;

        foreach (var entry in archive.Entries)
        {
            var path = entry.FullName.Replace('\\', '/');
            var name = path[(path.LastIndexOf('/') + 1)..];
            if (name.Length == 0 || name.StartsWith("._", StringComparison.Ordinal) ||
                path.Split('/').Contains("__MACOSX"))
                continue;

            var extension = Path.GetExtension(name).ToLowerInvariant();
            var target = extension == InputExtension ? inputs : outputs.GetValueOrDefault(extension);
            if (target is null)
                continue;

            var key = name[..^extension.Length];
            if (key.Length == 0)
                continue;
            if (target.ContainsKey(key))
                throw new BadRequestException($"File \"{name}\" xuất hiện nhiều lần trong file .zip.");

            target[key] = ReadText(entry, ref remaining);
        }

        var keys = inputs.Keys.Where(key => OutputExtensions.Any(ext => outputs[ext].ContainsKey(key)))
            .Order(Comparer<string>.Create(CompareNatural)).ToList();
        if (keys.Count == 0)
            throw new BadRequestException("Không tìm thấy cặp file trùng tên dạng 1.in / 1.out trong file .zip.");
        if (keys.Count > MaxTests)
            throw new BadRequestException($"File .zip có {keys.Count} test, tối đa {MaxTests} test.");

        return keys.Select(key => new ImportedTest(inputs[key],
            OutputExtensions.Select(ext => outputs[ext].GetValueOrDefault(key)).First(text => text is not null)!)).ToList();
    }

    private static string ReadText(ZipArchiveEntry entry, ref long remaining)
    {
        using var source = entry.Open();
        using var bytes = new MemoryStream();
        remaining -= CopyLimited(source, bytes, remaining, "Tổng dung lượng sau giải nén tối đa 20 MB.");
        bytes.Position = 0;
        using var reader = new StreamReader(bytes, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
        return NormalizeText(reader.ReadToEnd());
    }

    /// <summary>How test input and output are stored: LF line endings, no trailing whitespace.</summary>
    public static string NormalizeText(string value) => value.Replace("\r\n", "\n").TrimEnd();

    /// <summary>Copies at most <paramref name="limit"/> bytes and fails as soon as the source has more.</summary>
    private static long CopyLimited(Stream source, Stream destination, long limit, string tooLargeMessage)
    {
        var chunk = new byte[81920];
        long total = 0;
        int read;
        while ((read = source.Read(chunk, 0, chunk.Length)) > 0)
        {
            total += read;
            if (total > limit)
                throw new BadRequestException(tooLargeMessage);
            destination.Write(chunk, 0, read);
        }
        return total;
    }

    /// <summary>Orders digit runs by numeric value, so "2" comes before "10" and "a2" before "a10".</summary>
    private static int CompareNatural(string a, string b)
    {
        int i = 0, j = 0;
        while (i < a.Length && j < b.Length)
        {
            if (char.IsAsciiDigit(a[i]) && char.IsAsciiDigit(b[j]))
            {
                var startA = i;
                var startB = j;
                while (i < a.Length && char.IsAsciiDigit(a[i])) i++;
                while (j < b.Length && char.IsAsciiDigit(b[j])) j++;
                var numberA = a[startA..i].TrimStart('0');
                var numberB = b[startB..j].TrimStart('0');
                var byNumber = numberA.Length != numberB.Length
                    ? numberA.Length.CompareTo(numberB.Length)
                    : string.CompareOrdinal(numberA, numberB);
                if (byNumber != 0)
                    return byNumber;
            }
            else
            {
                var byChar = char.ToLowerInvariant(a[i]).CompareTo(char.ToLowerInvariant(b[j]));
                if (byChar != 0)
                    return byChar;
                i++;
                j++;
            }
        }
        var byRest = (a.Length - i).CompareTo(b.Length - j);
        return byRest != 0 ? byRest : string.CompareOrdinal(a, b);
    }
}
