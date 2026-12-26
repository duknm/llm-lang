// LỊCH SỬ THAY ĐỔI
// 2026-12-26: dùng LanguageResponse.From
// 2026-12-23: tạo file

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Reviews;
using Llm.Application.Vocabulary.Dtos;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Vocabulary;

/// <summary>Languages and word lists, with the caller's own card counts.</summary>
public class VocabularyService(IAppDbContext db, ICurrentUser currentUser, TimeProvider clock)
{
    public async Task<IReadOnlyList<LanguageResponse>> GetLanguagesAsync(CancellationToken ct) =>
        await db.Languages.AsNoTracking()
            .Where(l => l.IsActive)
            .OrderBy(l => l.Name)
            .Select(l => LanguageResponse.From(l))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<WordListResponse>> GetWordListsAsync(WordListQuery query, CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var dueBefore = LocalDay.CheckEnd(query.DueBefore, clock);

        return await db.WordLists.AsNoTracking()
            .Where(l => l.Language.IsActive)
            .OrderBy(l => l.Language.Name).ThenBy(l => l.OrderIndex)
            .Select(l => new WordListResponse(
                l.Id, l.Code, l.Language.Code, l.Language.Name, l.Name, l.Description,
                l.Entries.Count,
                db.ReviewCards.Count(c => c.UserId == userId
                    && db.WordListEntries.Any(e => e.WordListId == l.Id && e.WordId == c.WordId)),
                db.ReviewCards.Count(c => c.UserId == userId && c.DueAt < dueBefore
                    && db.WordListEntries.Any(e => e.WordListId == l.Id && e.WordId == c.WordId))))
            .ToListAsync(ct);
    }
}
