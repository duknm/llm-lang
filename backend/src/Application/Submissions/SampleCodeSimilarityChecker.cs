using System.Text;
using System.Text.RegularExpressions;

namespace CodeForge.Application.Submissions;

/// <summary>
/// Detects whether a learner submission copies sample code from a problem's
/// statement or editorial using verbatim, comment, and structural token-ngram checks.
/// </summary>
public static partial class SampleCodeSimilarityChecker
{
    private const int MinVerbatimLength = 40;
    private const int MinCompactBodyLength = 140;
    private const int MinTokensForStructuralCheck = 35;
    private const int NGramSize = 5;
    private const double StructuralJaccardThreshold = 0.85;

    private static readonly HashSet<string> PreservedTokens = new(StringComparer.Ordinal)
    {
        // C / C++ / Java / Python keywords & primitive types
        "auto", "bool", "break", "case", "char", "class", "const", "constexpr", "continue",
        "default", "do", "double", "else", "enum", "false", "float", "for", "if", "inline",
        "int", "long", "namespace", "new", "nullptr", "operator", "private", "protected",
        "public", "return", "short", "signed", "sizeof", "static", "struct", "switch",
        "template", "this", "throw", "true", "typedef", "typename", "unsigned", "using",
        "void", "while", "def", "elif", "except", "finally", "from", "import", "in", "is",
        "lambda", "none", "nonlocal", "not", "or", "and", "pass", "raise", "try", "with",
        "yield", "boolean", "byte", "extends", "final", "implements", "interface", "null",
        "String", "System", "var",

        // Common competitive-programming types, containers & IO symbols
        "main", "solve", "string", "vector", "pair", "tuple", "array", "bitset", "deque",
        "list", "map", "multimap", "set", "multiset", "unordered_map", "unordered_set",
        "priority_queue", "queue", "stack", "std", "cin", "cout", "cerr", "getline",
        "scanf", "printf", "puts", "getchar", "endl", "abs", "llabs", "min", "max",
        "minmax", "swap", "sort", "stable_sort", "reverse", "unique", "lower_bound",
        "upper_bound", "binary_search", "max_element", "min_element", "accumulate", "fill",
        "fill_n", "count", "find", "gcd", "lcm", "pow", "sqrt", "ceil", "floor", "round",
        "push_back", "emplace_back", "pop_back", "push", "emplace", "pop", "front", "back",
        "top", "size", "length", "empty", "clear", "resize", "assign", "begin", "end",
        "rbegin", "rend", "first", "second", "make_pair", "tie", "substr", "append",
        "insert", "erase", "contains", "range", "len", "print", "sorted", "sum",
        "int64_t", "uint64_t", "size_t", "ll", "ull", "INT_MAX", "INT_MIN", "LLONG_MAX",
        "LLONG_MIN",
    };

    private static readonly HashSet<string> PreprocessorKeywords = new(StringComparer.Ordinal)
    {
        "include", "define", "undef", "ifdef", "ifndef", "if", "elif", "else", "endif",
        "pragma", "error", "line",
    };

    private static readonly string[] BoilerplatePrefixes =
    [
        "#include",
        "#define",
        "#pragma",
        "using namespace",
        "ios::sync_with_stdio",
        "ios_base::sync_with_stdio",
        "std::ios::sync_with_stdio",
        "std::ios_base::sync_with_stdio",
        "cin.tie",
        "std::cin.tie",
        "cout.tie",
        "std::cout.tie",
        "import ",
        "from ",
    ];

    [GeneratedRegex(@"(?m)^##\s+Code\s+mẫu\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SampleSectionHeadingRegex();

    [GeneratedRegex(@"```[^\n]*\r?\n([\s\S]*?)```", RegexOptions.CultureInvariant)]
    private static partial Regex FencedCodeBlockRegex();

    [GeneratedRegex(@"\s+", RegexOptions.CultureInvariant)]
    private static partial Regex WhitespaceRunRegex();

    public static bool IsTooSimilarToSample(string? submittedCode, string? statementMarkdown, string? editorialMarkdown)
    {
        if (string.IsNullOrWhiteSpace(submittedCode))
            return false;

        var samples = ExtractSampleCodeBlocks(statementMarkdown, editorialMarkdown);
        if (samples.Count == 0)
            return false;

        var submittedNormalized = CollapseWhitespace(submittedCode);
        var submittedLex = LexCode(submittedCode);
        var submittedBody = StripBoilerplateLines(submittedLex.StrippedCode);
        var submittedCompact = RemoveAllWhitespace(submittedBody);
        var submittedTokens = LexCode(submittedBody).Tokens;

        foreach (var sampleCode in samples)
        {
            // Check A: exact verbatim match (whitespace-normalized)
            var sampleNormalized = CollapseWhitespace(sampleCode);
            if (sampleNormalized.Length >= MinVerbatimLength
                && string.Equals(submittedNormalized, sampleNormalized, StringComparison.Ordinal))
            {
                return true;
            }

            // Check A2: copied instructional comments from the sample code
            var sampleLex = LexCode(sampleCode);
            if (SharesSampleComments(submittedLex.Comments, sampleLex.Comments))
                return true;

            // Check B: exact compact body match after stripping comments & boilerplate
            var sampleBody = StripBoilerplateLines(sampleLex.StrippedCode);
            var sampleCompact = RemoveAllWhitespace(sampleBody);
            if (sampleCompact.Length >= MinCompactBodyLength
                && string.Equals(submittedCompact, sampleCompact, StringComparison.Ordinal))
            {
                return true;
            }

            // Check C: structural token 5-gram Jaccard similarity (catches variable renaming)
            var sampleTokens = LexCode(sampleBody).Tokens;
            if (sampleTokens.Count >= MinTokensForStructuralCheck
                && submittedTokens.Count >= MinTokensForStructuralCheck)
            {
                var jaccard = ComputeNGramJaccard(submittedTokens, sampleTokens, NGramSize);
                if (jaccard >= StructuralJaccardThreshold)
                    return true;
            }
        }

        return false;
    }

    private static List<string> ExtractSampleCodeBlocks(string? statementMarkdown, string? editorialMarkdown)
    {
        var blocks = new List<string>();

        if (!string.IsNullOrWhiteSpace(statementMarkdown))
        {
            var headingMatch = SampleSectionHeadingRegex().Match(statementMarkdown);
            if (headingMatch.Success)
            {
                var tail = statementMarkdown[headingMatch.Index..];
                AddFencedBlocks(tail, blocks);
            }
        }

        if (!string.IsNullOrWhiteSpace(editorialMarkdown))
            AddFencedBlocks(editorialMarkdown, blocks);

        return blocks;
    }

    private static void AddFencedBlocks(string markdownSection, List<string> destination)
    {
        foreach (Match match in FencedCodeBlockRegex().Matches(markdownSection))
        {
            var code = match.Groups[1].Value;
            if (!string.IsNullOrWhiteSpace(code))
                destination.Add(code);
        }
    }

    private static bool SharesSampleComments(HashSet<string> submittedComments, HashSet<string> sampleComments)
    {
        if (sampleComments.Count == 0 || submittedComments.Count == 0)
            return false;

        if (sampleComments.Count == 1)
        {
            var only = sampleComments.First();
            return only.Length >= 20 && submittedComments.Contains(only);
        }

        var overlap = 0;
        foreach (var comment in sampleComments)
        {
            if (submittedComments.Contains(comment))
            {
                overlap++;
                if (overlap >= 2)
                    return true;
            }
        }

        return false;
    }

    private static string CollapseWhitespace(string input) =>
        WhitespaceRunRegex().Replace(input.Trim(), " ");

    private static string RemoveAllWhitespace(string input) =>
        WhitespaceRunRegex().Replace(input, string.Empty);

    private static string StripBoilerplateLines(string code)
    {
        var sb = new StringBuilder(code.Length);
        using var reader = new StringReader(code);
        string? line;
        while ((line = reader.ReadLine()) is not null)
        {
            var trimmed = line.TrimStart();
            if (trimmed.Length == 0)
                continue;

            var isBoilerplate = false;
            foreach (var prefix in BoilerplatePrefixes)
            {
                if (trimmed.StartsWith(prefix, StringComparison.Ordinal))
                {
                    isBoilerplate = true;
                    break;
                }
            }

            if (!isBoilerplate)
                sb.AppendLine(line);
        }

        return sb.ToString();
    }

    private static double ComputeNGramJaccard(List<string> left, List<string> right, int n)
    {
        if (left.Count < n || right.Count < n)
            return 0.0;

        var leftSet = BuildNGrams(left, n);
        var rightSet = BuildNGrams(right, n);

        var intersection = 0;
        foreach (var gram in leftSet)
        {
            if (rightSet.Contains(gram))
                intersection++;
        }

        var union = leftSet.Count + rightSet.Count - intersection;
        return union == 0 ? 0.0 : (double)intersection / union;
    }

    private static HashSet<string> BuildNGrams(List<string> tokens, int n)
    {
        var grams = new HashSet<string>(Math.Max(1, tokens.Count - n + 1), StringComparer.Ordinal);
        var sb = new StringBuilder();
        for (var i = 0; i <= tokens.Count - n; i++)
        {
            sb.Clear();
            for (var k = 0; k < n; k++)
            {
                if (k > 0) sb.Append('\x1f');
                sb.Append(tokens[i + k]);
            }
            grams.Add(sb.ToString());
        }
        return grams;
    }

    private static LexResult LexCode(string code)
    {
        var stripped = new StringBuilder(code.Length);
        var comments = new HashSet<string>(StringComparer.Ordinal);
        var tokens = new List<string>();
        var i = 0;
        var len = code.Length;

        while (i < len)
        {
            var ch = code[i];

            // String or char literal
            if (ch is '"' or '\'')
            {
                var quote = ch;
                stripped.Append(ch);
                i++;
                while (i < len)
                {
                    var cur = code[i];
                    stripped.Append(cur);
                    i++;
                    if (cur == '\\' && i < len)
                    {
                        stripped.Append(code[i]);
                        i++;
                        continue;
                    }
                    if (cur == quote)
                        break;
                }
                tokens.Add("STR");
                continue;
            }

            // Line comment //
            if (ch == '/' && i + 1 < len && code[i + 1] == '/')
            {
                i += 2;
                var start = i;
                while (i < len && code[i] is not ('\r' or '\n'))
                    i++;
                AddCommentIfMeaningful(code[start..i], comments);
                stripped.Append(' ');
                continue;
            }

            // Block comment /* ... */
            if (ch == '/' && i + 1 < len && code[i + 1] == '*')
            {
                i += 2;
                var start = i;
                while (i + 1 < len && !(code[i] == '*' && code[i + 1] == '/'))
                    i++;
                var end = i;
                if (i + 1 < len)
                    i += 2;
                else
                    i = len;
                AddCommentIfMeaningful(code[start..end], comments);
                stripped.Append(' ');
                continue;
            }

            // '#' is Python comment unless followed by a C/C++ preprocessor keyword
            if (ch == '#')
            {
                var after = i + 1;
                while (after < len && code[after] is ' ' or '\t')
                    after++;
                var wordStart = after;
                while (after < len && (char.IsLetterOrDigit(code[after]) || code[after] == '_'))
                    after++;
                var directive = code[wordStart..after];

                if (!PreprocessorKeywords.Contains(directive))
                {
                    i++;
                    var start = i;
                    while (i < len && code[i] is not ('\r' or '\n'))
                        i++;
                    AddCommentIfMeaningful(code[start..i], comments);
                    stripped.Append(' ');
                    continue;
                }
            }

            // Whitespace
            if (char.IsWhiteSpace(ch))
            {
                stripped.Append(ch);
                i++;
                continue;
            }

            // Number literal
            if (char.IsDigit(ch))
            {
                var start = i;
                while (i < len && (char.IsLetterOrDigit(code[i]) || code[i] is '.' or '\''))
                    i++;
                stripped.Append(code[start..i]);
                tokens.Add("NUM");
                continue;
            }

            // Identifier / keyword
            if (char.IsLetter(ch) || ch == '_')
            {
                var start = i;
                while (i < len && (char.IsLetterOrDigit(code[i]) || code[i] == '_'))
                    i++;
                var ident = code[start..i];
                stripped.Append(ident);
                tokens.Add(PreservedTokens.Contains(ident) ? ident : "ID");
                continue;
            }

            // Two-character operators
            if (i + 1 < len)
            {
                var two = code.Substring(i, 2);
                if (two is "==" or "!=" or "<=" or ">=" or "&&" or "||" or "<<" or ">>"
                    or "++" or "--" or "+=" or "-=" or "*=" or "/=" or "%=" or "->" or "::")
                {
                    stripped.Append(two);
                    tokens.Add(two);
                    i += 2;
                    continue;
                }
            }

            // Single character punctuation / operator
            stripped.Append(ch);
            tokens.Add(ch.ToString());
            i++;
        }

        return new LexResult(stripped.ToString(), comments, tokens);
    }

    private static void AddCommentIfMeaningful(string rawComment, HashSet<string> comments)
    {
        var normalized = CollapseWhitespace(rawComment).ToLowerInvariant();
        if (normalized.Length >= 12)
            comments.Add(normalized);
    }

    private sealed record LexResult(string StrippedCode, HashSet<string> Comments, List<string> Tokens);
}
