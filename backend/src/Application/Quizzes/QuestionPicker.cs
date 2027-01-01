// LỊCH SỬ THAY ĐỔI
// 2027-01-01: bỏ cụm quá dài trước khi loại bản trùng; nhiều mục tranh nhau thì thử lại theo thứ tự khác
// 2027-01-01: tạo file, lấy câu ngẫu nhiên để ghép đề

using Llm.Domain.Entities;

namespace Llm.Application.Quizzes;

/// <summary>What is taken as a whole: one question, or a passage with all of its questions.</summary>
/// <param name="Position">Where it is in the course.</param>
/// <param name="Revisions">By QuizGrading.RevisionOf, one for each question.</param>
/// <param name="WrongShare">0 to 1; null when nobody has answered it.</param>
public record QuestionUnit(
    int Position, bool IsPassage, IReadOnlyList<QuizQuestion> Questions, IReadOnlyList<string> Revisions, double? WrongShare = null)
{
    public int Size => Questions.Count;
}

/// <summary>Why fewer questions were taken than wanted.</summary>
public enum MixShortfall
{
    NotEnough,

    /// <summary>There are more, but only in passages that are too long for what is left.</summary>
    WholePassages,
    NoPassageRoom,

    /// <summary>The chapter or lesson has no quiz any more, or is not in the course.</summary>
    SourceGone,
}

/// <summary>Takes questions at random. Knows nothing of the database, and gets its Random, so that tests can control it.</summary>
public static class QuestionPicker
{
    public record Wanted(IReadOnlyList<QuestionUnit> Units, int Count);

    public record Taken(IReadOnlyList<QuestionUnit> Units, MixShortfall? Shortfall);

    /// <summary>How many orders of `wanted` are tried when something falls short. It need not be the best one there is.</summary>
    private const int MaxTries = 10;

    /// <summary>
    /// One result for each of `wanted`. No question is taken twice, nor one of `avoid`. `passageRoom` is for all of them
    /// together. No count may be above 100.
    /// </summary>
    public static IReadOnlyList<Taken> Pick(
        IReadOnlyList<Wanted> wanted, IEnumerable<string> avoid, int passageRoom, bool prefersMissed, Random random)
    {
        var avoided = avoid.ToHashSet();
        // Whoever can spare the least goes first: a question that is in two lessons should not leave one of them short.
        var order = Enumerable.Range(0, wanted.Count).OrderBy(i =>
            wanted[i].Units.Where(u => !u.Revisions.Any(avoided.Contains)).SelectMany(u => u.Revisions).Distinct().Count() - wanted[i].Count)
            .ToArray();
        var best = PickInOrder(order, wanted, avoided, passageRoom, prefersMissed, random);

        // That is only a guess. What still falls short goes first the next time, or chance decides when that was tried already.
        var (last, tried) = (best, new List<int[]> { order });
        while (wanted.Count > 1 && best.Any(t => t.Shortfall is not null) && tried.Count < MaxTries)
        {
            order = order.OrderBy(i => last[i].Shortfall is null).ToArray();
            // With few parts there may be no new order left, so not for ever.
            for (var i = 0; i < MaxTries && tried.Any(order.SequenceEqual); i++)
                random.Shuffle(order);
            tried.Add(order);
            last = PickInOrder(order, wanted, avoided, passageRoom, prefersMissed, random);
            if (last.Sum(SizeOf) > best.Sum(SizeOf))
                best = last;
        }
        return best;
    }

    private static int SizeOf(Taken taken) => taken.Units.Sum(u => u.Size);

    private static Taken[] PickInOrder(
        int[] order, IReadOnlyList<Wanted> wanted, HashSet<string> avoided, int passageRoom, bool prefersMissed, Random random)
    {
        var used = avoided.ToHashSet();
        var results = new Taken[wanted.Count];
        foreach (var index in order)
        {
            results[index] = PickOne(wanted[index], used, passageRoom, prefersMissed, random);
            used.UnionWith(results[index].Units.SelectMany(u => u.Revisions));
            passageRoom -= results[index].Units.Count(u => u.IsPassage);
        }
        return results;
    }

    private static Taken PickOne(Wanted wanted, HashSet<string> used, int passageRoom, bool prefersMissed, Random random)
    {
        var shuffled = wanted.Units.Where(u => !u.Revisions.Any(used.Contains)).ToArray();
        random.Shuffle(shuffled);
        // Sorting is stable, so the same share stays in random order.
        if (prefersMissed)
            shuffled = shuffled.OrderByDescending(u => u.WrongShare ?? -1).ToArray();

        // What is too long can never be taken, so it must not keep out a shorter copy either.
        var fitting = shuffled.Where(u => u.Size <= wanted.Count).ToArray();
        var units = WithoutCopies(fitting, fitting);
        var total = LargestTotal(units, wanted.Count, passageRoom);
        var totalWithRoom = total;
        if (total < wanted.Count)
        {
            totalWithRoom = LargestTotal(units, wanted.Count, units.Count);
            // The same passage with more or fewer questions may have kept out the one that is needed.
            foreach (var preferred in new[] { fitting.OrderByDescending(u => u.Size), fitting.OrderBy(u => u.Size) })
            {
                var others = WithoutCopies(fitting, preferred);
                var othersTotal = LargestTotal(others, wanted.Count, passageRoom);
                if (othersTotal > total)
                    (units, total) = (others, othersTotal);
                totalWithRoom = Math.Max(totalWithRoom, LargestTotal(others, wanted.Count, others.Count));
            }
        }

        MixShortfall? shortfall =
            total == wanted.Count ? null
            : total < totalWithRoom ? MixShortfall.NoPassageRoom
            // Of everything there is, also what is too long.
            : shuffled.SelectMany(u => u.Revisions).Distinct().Count() <= total ? MixShortfall.NotEnough
            : MixShortfall.WholePassages;
        return new Taken(Choose(units, total, passageRoom, prefersMissed, random), shortfall);
    }

    /// <summary>In the order of `units`. Of two with the same question, the one that comes first in `preferred` stays.</summary>
    private static List<QuestionUnit> WithoutCopies(QuestionUnit[] units, IEnumerable<QuestionUnit> preferred)
    {
        var seen = new HashSet<string>();
        var kept = new HashSet<QuestionUnit>(ReferenceEqualityComparer.Instance);
        foreach (var unit in preferred.Where(u => !u.Revisions.Any(seen.Contains)))
        {
            kept.Add(unit);
            seen.UnionWith(unit.Revisions);
        }
        return units.Where(kept.Contains).ToList();
    }

    private static int LargestTotal(IReadOnlyList<QuestionUnit> units, int count, int passageRoom)
    {
        var totals = TotalsFrom(units, count, passageRoom)[0][^1];
        while (!Has(totals, count))
            count--;
        return count;
    }

    /// <summary>Exactly `total` questions, which must be possible.</summary>
    private static List<QuestionUnit> Choose(
        List<QuestionUnit> units, int total, int passageRoom, bool prefersMissed, Random random)
    {
        // Taken in random order until there are enough, questions in passages would come up less often than the others.
        // So passages first get the part that is theirs, and chance decides about the last one.
        var passageShare = 0.0;
        if (!prefersMissed)
        {
            units = units.OrderByDescending(u => u.IsPassage).ToList();
            passageShare = (double)total * units.Where(u => u.IsPassage).Sum(u => u.Size) / Math.Max(1, units.Sum(u => u.Size));
        }

        var totals = TotalsFrom(units, total, passageRoom);
        var chosen = new List<QuestionUnit>();
        var left = total;
        var room = totals[0].Length - 1;
        for (var i = 0; i < units.Count && left > 0; i++)
        {
            var unit = units[i];
            var roomAfter = room - (unit.IsPassage ? 1 : 0);
            var canTake = unit.Size <= left && roomAfter >= 0 && Has(totals[i + 1][roomAfter], left - unit.Size);
            if (!canTake)
                continue;
            // When the rest cannot make up for it, it is taken no matter what.
            if (unit.IsPassage && !prefersMissed && Has(totals[i + 1][room], left))
            {
                var isTaken = unit.Size <= passageShare || random.NextDouble() * unit.Size < passageShare;
                passageShare = isTaken ? passageShare - unit.Size : 0;
                if (!isTaken)
                    continue;
            }
            else if (unit.IsPassage)
            {
                passageShare -= unit.Size;
            }
            chosen.Add(unit);
            left -= unit.Size;
            room = roomAfter;
        }
        return chosen;
    }

    /// <summary>
    /// [i][room]: bit n is set when units from i on, with at most `room` passages, can add up to exactly n questions.
    /// </summary>
    private static UInt128[][] TotalsFrom(IReadOnlyList<QuestionUnit> units, int count, int passageRoom)
    {
        // More room than passages changes nothing.
        var maxRoom = Math.Min(Math.Max(0, passageRoom), units.Count(u => u.IsPassage && u.Size <= count));
        var mask = (UInt128.One << (count + 1)) - 1;
        var totals = new UInt128[units.Count + 1][];
        totals[^1] = Enumerable.Repeat(UInt128.One, maxRoom + 1).ToArray();
        for (var i = units.Count - 1; i >= 0; i--)
        {
            var (next, unit) = (totals[i + 1], units[i]);
            totals[i] = new UInt128[maxRoom + 1];
            for (var room = 0; room <= maxRoom; room++)
            {
                var roomAfter = room - (unit.IsPassage ? 1 : 0);
                totals[i][room] = next[room];
                if (roomAfter >= 0 && unit.Size <= count)
                    totals[i][room] |= (next[roomAfter] << unit.Size) & mask;
            }
        }
        return totals;
    }

    private static bool Has(UInt128 totals, int count) => (totals >> count & 1) == 1;
}
