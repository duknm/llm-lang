// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file, ghép đề từ câu có sẵn trong khóa

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Quizzes.Dtos;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Quizzes;

/// <summary>Takes questions out of the lesson quizzes of a course, for a quiz that is being written. Saves nothing.</summary>
public class QuizMixService(IAppDbContext db, ICurrentUser user, CourseProgressService progress, Random random)
{
    private record SourceLesson(Guid Id, Guid ChapterId, Guid QuizId);

    /// <summary>Always the same number of queries, whatever is asked for; two more with PrefersMissed.</summary>
    public async Task<QuizMixResponse> MixAsync(Guid courseId, QuizMixRequest request, CancellationToken ct)
    {
        user.RequireEditor();
        var ownerId = await db.Courses.Where(c => c.Id == courseId).Select(c => (Guid?)c.OwnerId).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.CourseNotFound);
        user.EnsureCanEdit(ownerId);

        var picks = request.Picks!;
        var lessons = (await db.Lessons.AsNoTracking()
                .Where(l => l.Chapter.CourseId == courseId && l.Quiz != null && l.Id != request.ExceptLessonId)
                .InCourseOrder()
                .Select(l => new SourceLesson(l.Id, l.ChapterId, l.Quiz!.Id))
                .ToListAsync(ct))
            .Where(l => picks.Any(p => IsFrom(p, l)))
            .ToList();
        var quizIds = lessons.Select(l => l.QuizId).ToList();
        var questions = (await db.QuizQuestions.AsNoTracking()
                .Where(q => quizIds.Contains(q.QuizId))
                .OrderBy(q => q.OrderIndex).ThenBy(q => q.Id)
                .ToListAsync(ct))
            .ToLookup(q => q.QuizId);
        var passages = await db.QuizPassages.AsNoTracking()
            .Where(p => quizIds.Contains(p.QuizId))
            .ToDictionaryAsync(p => p.Id, ct);
        var wrongShares = request.PrefersMissed ? await progress.GetWrongSharesAsync(courseId, quizIds, ct) : [];

        var unitsByLesson = new Dictionary<Guid, List<QuestionUnit>>();
        var position = 0;
        foreach (var lesson in lessons)
        {
            unitsByLesson[lesson.Id] = questions[lesson.QuizId]
                // Its passage was deleted between the two queries: the quiz is just being edited.
                .Where(q => q.PassageId is null || passages.ContainsKey(q.PassageId.Value))
                .GroupBy(q => q.PassageId ?? q.Id)
                .Where(unit => request.Types is null || unit.All(q => request.Types.Contains(q.Type)))
                .Select(unit => ToUnit(position++, unit.ToList(), passages, wrongShares))
                .ToList();
        }

        var sources = picks.Select(p => lessons.Where(l => IsFrom(p, l)).ToList()).ToList();
        var taken = QuestionPicker.Pick(
            picks.Zip(sources, (p, from) => new QuestionPicker.Wanted(from.SelectMany(l => unitsByLesson[l.Id]).ToList(), p.Count)).ToList(),
            RevisionsOf(request.Avoid), request.PassageRoom, request.PrefersMissed, random);

        var units = taken.SelectMany(t => t.Units).OrderBy(u => u.Position).ToArray();
        if (request.IsShuffled)
            random.Shuffle(units);
        var usedPassages = units.Where(u => u.IsPassage).Select(u => passages[u.Questions[0].PassageId!.Value]).ToList();
        var lessonIds = lessons.ToDictionary(l => l.QuizId, l => l.Id);
        return new QuizMixResponse(
            units.SelectMany(u => u.Questions)
                .Select(q => new QuizMixQuestionResponse(
                    lessonIds[q.QuizId], q.Type, q.Prompt, q.AudioText, q.Options, q.Answers, q.Explanation, q.WordText,
                    q.PassageId is { } id ? usedPassages.FindIndex(p => p.Id == id) : null))
                .ToList(),
            usedPassages.Select(p => new QuizMixPassageResponse(p.Title, p.Content, p.Source)).ToList(),
            taken.Zip(sources, (t, from) => new QuizMixPickResponse(
                t.Units.Sum(u => u.Size), from.Count == 0 ? MixShortfall.SourceGone : t.Shortfall)).ToList());
    }

    private static bool IsFrom(QuizMixPick pick, SourceLesson lesson) => pick.LessonId == lesson.Id || pick.ChapterId == lesson.ChapterId;

    private static QuestionUnit ToUnit(
        int position, List<QuizQuestion> questions, Dictionary<Guid, QuizPassage> passages, Dictionary<Guid, double> wrongShares)
    {
        var passage = questions[0].PassageId is { } id ? passages[id] : null;
        var revised = questions.Select(q => (Question: q, Revision: QuizGrading.RevisionOf(q, passage?.Title, passage?.Content)))
            // A passage that asks the same twice is still whole without the second one.
            .DistinctBy(q => q.Revision).ToList();
        var shares = questions.Where(q => wrongShares.ContainsKey(q.Id)).Select(q => wrongShares[q.Id]).ToList();
        return new QuestionUnit(
            position, passage is not null, revised.Select(q => q.Question).ToList(), revised.Select(q => q.Revision).ToList(),
            shares.Count == 0 ? null : shares.Average());
    }

    /// <summary>Cleaned exactly as QuizManageService stores them: a space too many must not hide a copy.</summary>
    private static IEnumerable<string> RevisionsOf(QuizMixAvoid? avoid)
    {
        foreach (var question in avoid?.Questions ?? [])
        {
            if (question?.Type is not { } type)
                continue;
            var passage = question.PassageIndex is >= 0 and { } index ? avoid!.Passages?.ElementAtOrDefault(index) : null;
            yield return QuizGrading.RevisionOf(
                new QuizQuestion
                {
                    Type = type,
                    Prompt = QuizGrading.Clean(question.Prompt ?? string.Empty),
                    AudioText = QuizGrading.CleanOptional(question.AudioText),
                    Options = QuizGrading.CleanAll(question.Options),
                    Answers = QuizGrading.CleanAll(question.Answers),
                },
                QuizGrading.CleanOptional(passage?.Title),
                passage is null ? null : QuizGrading.Clean(passage.Content ?? string.Empty));
        }
    }
}
