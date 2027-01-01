// LỊCH SỬ THAY ĐỔI
// 2026-12-31: thêm câu trả lời của các lượt làm lại câu sai
// 2026-12-30: tạo file, liệt kê hình còn nằm trong bài giảng, quiz và bài đã làm

using System.Text.RegularExpressions;
using Llm.Application.Abstractions;
using Llm.Application.Images.Dtos;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Images;

/// <summary>
/// The pictures themselves are in a store at Cloudflare (frontend/functions/images); the database only has their paths,
/// inside texts.
/// </summary>
public partial class ImageService(IAppDbContext db)
{
    private const string Folder = "images/";

    /// <summary>On purpose wider than what the pages draw: a name that is found once too often only stays in the store.</summary>
    [GeneratedRegex(@"images/([0-9a-f]{32}\.(?:png|jpg|webp))")]
    private static partial Regex ImagePath();

    /// <summary>
    /// Every picture that some text still has. A picture that is missing here gets deleted, so a new column that can show
    /// one has to be added.
    /// </summary>
    public async Task<UsedImagesResponse> GetUsedAsync(CancellationToken ct)
    {
        var names = new SortedSet<string>(StringComparer.Ordinal);

        await AddAsync(db.Lessons.Where(l => l.ContentMarkdown.Contains(Folder)).Select(l => l.ContentMarkdown));
        // Also those of homework, which is a quiz of its own.
        await AddAsync(db.QuizPassages.Where(p => p.Content.Contains(Folder)).Select(p => p.Content));
        await AddAsync(db.QuizPassages.Where(p => p.Title != null && p.Title.Contains(Folder)).Select(p => p.Title!));
        // What learners were asked and answered at the time. A whole class has the same texts.
        await AddAsync(db.QuizAttemptAnswers.Where(a => a.Prompt.Contains(Folder)).Select(a => a.Prompt).Distinct());
        await AddAsync(db.QuizAttemptAnswers.Where(a => a.GivenAnswer.Contains(Folder)).Select(a => a.GivenAnswer).Distinct());
        // Without their Prompt: it is only used while the question still has the same one.
        await AddAsync(db.MistakeAnswers.Where(a => a.GivenAnswer.Contains(Folder)).Select(a => a.GivenAnswer).Distinct());

        // Join and not Any: the in-memory database of the tests cannot look into a list.
        var questions = db.QuizQuestions
            .Where(q => q.Prompt.Contains(Folder)
                || (q.Explanation != null && q.Explanation.Contains(Folder))
                || string.Join("\n", q.Options).Contains(Folder)
                || string.Join("\n", q.Answers).Contains(Folder))
            .Select(q => new { q.Prompt, q.Explanation, q.Options, q.Answers });
        await foreach (var q in questions.AsAsyncEnumerable().WithCancellation(ct))
        {
            foreach (var text in q.Options.Concat(q.Answers).Append(q.Prompt).Append(q.Explanation ?? ""))
                Add(text);
        }

        return new UsedImagesResponse([.. names]);

        async Task AddAsync(IQueryable<string> texts)
        {
            await foreach (var text in texts.AsAsyncEnumerable().WithCancellation(ct))
                Add(text);
        }

        void Add(string text)
        {
            foreach (Match match in ImagePath().Matches(text))
                names.Add(match.Groups[1].Value);
        }
    }
}
