// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file, lấy câu ngẫu nhiên: đủ số, đi cả cụm, không trùng, không thiên lệch

using Llm.Application.Quizzes;
using Llm.Domain.Entities;
using static Llm.Application.Quizzes.QuestionPicker;

namespace Llm.Application.Tests.Quizzes;

public class QuestionPickerTests
{
    private const int AnyRoom = 20;

    /// <summary>A size of 1 is a question of its own, more is a passage.</summary>
    private static List<QuestionUnit> Units(params int[] sizes) =>
        sizes.Select((size, i) => Unit(i, size > 1, Enumerable.Range(0, size).Select(n => $"{i}.{n}").ToArray())).ToList();

    private static QuestionUnit Unit(int position, bool isPassage, params string[] revisions) =>
        new(position, isPassage, revisions.Select(r => new QuizQuestion { Prompt = r }).ToList(), revisions);

    private static List<QuestionUnit> Singles(string prefix, int count) =>
        Enumerable.Range(0, count).Select(i => Unit(i, false, $"{prefix}{i}")).ToList();

    private static Taken Take(
        List<QuestionUnit> units, int count, int room = AnyRoom, bool prefersMissed = false, int seed = 1, params string[] avoid) =>
        Pick([new Wanted(units, count)], avoid, room, prefersMissed, new Random(seed)).Single();

    private static int SizeOf(Taken taken) => taken.Units.Sum(u => u.Size);

    [Theory]
    [InlineData(10, 4, 4, null)]
    [InlineData(4, 4, 4, null)]
    [InlineData(3, 10, 3, MixShortfall.NotEnough)]
    [InlineData(0, 5, 0, MixShortfall.NotEnough)]
    public void Takes_as_many_as_wanted_or_all_there_are(int available, int wanted, int expected, MixShortfall? shortfall)
    {
        var taken = Take(Singles("q", available), wanted);
        Assert.Equal((expected, shortfall), (SizeOf(taken), taken.Shortfall));
        Assert.Equal(expected, taken.Units.Select(u => u.Position).Distinct().Count());
    }

    [Theory]
    // Stopping at the 6 would leave 10 out of reach.
    [InlineData(new[] { 6, 5, 5 }, 10, 10, null)]
    [InlineData(new[] { 8, 8 }, 10, 8, MixShortfall.WholePassages)]
    [InlineData(new[] { 5 }, 4, 0, MixShortfall.WholePassages)]
    [InlineData(new[] { 5, 1, 1 }, 4, 2, MixShortfall.WholePassages)]
    [InlineData(new[] { 5, 1, 1 }, 6, 6, null)]
    [InlineData(new[] { 7, 4, 3, 1 }, 8, 8, null)]
    [InlineData(new[] { 100 }, 100, 100, null)]
    public void Gets_as_close_as_whole_passages_allow(int[] sizes, int wanted, int expected, MixShortfall? shortfall)
    {
        foreach (var prefersMissed in new[] { false, true })
        {
            for (var seed = 0; seed < 200; seed++)
            {
                var taken = Take(Units(sizes), wanted, prefersMissed: prefersMissed, seed: seed);
                Assert.Equal((expected, shortfall), (SizeOf(taken), taken.Shortfall));
            }
        }
    }

    [Fact]
    public void Never_takes_more_passages_than_there_is_room_for()
    {
        for (var seed = 0; seed < 200; seed++)
        {
            var taken = Take(Units(2, 2, 2, 3, 1), 8, room: 2, seed: seed);
            Assert.Equal((6, MixShortfall.NoPassageRoom), (SizeOf(taken), taken.Shortfall));
            Assert.Equal(2, taken.Units.Count(u => u.IsPassage));
        }
        Assert.Equal((1, MixShortfall.NoPassageRoom), (SizeOf(Take(Units(2, 1), 2, room: 0)), Take(Units(2, 1), 2, room: 0).Shortfall));
    }

    [Fact]
    public void Shares_the_room_for_passages_between_everything_that_is_wanted()
    {
        var one = new List<QuestionUnit> { Unit(0, true, "a", "b"), Unit(1, true, "c", "d") };
        var two = new List<QuestionUnit> { Unit(2, true, "e", "f"), Unit(3, true, "g", "h") };
        var taken = Pick([new Wanted(one, 4), new Wanted(two, 4)], [], 3, false, new Random(1));
        Assert.Equal(3, taken.Sum(t => t.Units.Count));
        Assert.Single(taken, t => t.Shortfall == MixShortfall.NoPassageRoom);
    }

    [Fact]
    public void Leaves_out_what_to_avoid_and_the_whole_passage_of_it()
    {
        var units = new List<QuestionUnit> { Unit(0, false, "a"), Unit(1, true, "b", "c"), Unit(2, false, "d") };
        var taken = Take(units, 4, avoid: ["a", "c"]);
        Assert.Equal([2], taken.Units.Select(u => u.Position));
        Assert.Equal(MixShortfall.NotEnough, taken.Shortfall);
    }

    [Fact]
    public void Takes_a_question_that_is_there_twice_only_once()
    {
        var twice = new List<QuestionUnit> { Unit(0, false, "same"), Unit(1, false, "same"), Unit(2, false, "other") };
        Assert.Equal(2, SizeOf(Take(twice, 3)));

        for (var seed = 0; seed < 50; seed++)
        {
            // The second lesson has nothing else, so the first one must leave it alone.
            var taken = Pick(
                [new Wanted([Unit(0, false, "same"), Unit(1, false, "x"), Unit(2, false, "y")], 2), new Wanted([Unit(3, false, "same")], 1)],
                [], AnyRoom, false, new Random(seed));
            Assert.Equal([2, 1], taken.Select(SizeOf));
            Assert.Equal(3, taken.SelectMany(t => t.Units).SelectMany(u => u.Revisions).Distinct().Count());
        }
    }

    [Fact]
    public void Takes_the_longer_copy_of_a_passage_when_only_that_is_enough()
    {
        var units = new List<QuestionUnit> { Unit(0, true, "a", "b"), Unit(1, true, "a", "b", "c", "d") };
        for (var seed = 0; seed < 50; seed++)
            Assert.Equal(4, SizeOf(Take(units, 4, seed: seed)));
    }

    [Fact]
    public void Takes_what_the_class_gets_wrong_first_and_still_as_many()
    {
        QuestionUnit Missed(int position, double? share, int size = 1) =>
            Unit(position, size > 1, Enumerable.Range(0, size).Select(n => $"{position}.{n}").ToArray()) with { WrongShare = share };

        var units = new List<QuestionUnit> { Missed(0, null), Missed(1, 0), Missed(2, 0.9), Missed(3, 0.5), Missed(4, 0.6, size: 3) };
        for (var seed = 0; seed < 20; seed++)
        {
            Assert.Equal([2], Take(units, 1, prefersMissed: true, seed: seed).Units.Select(u => u.Position));
            Assert.Equal([2, 4], Take(units, 4, prefersMissed: true, seed: seed).Units.Select(u => u.Position).Order());
            // Nobody has answered the first one: after the one that everybody gets right.
            Assert.Equal([1, 2, 3, 4], Take(units, 6, prefersMissed: true, seed: seed).Units.Select(u => u.Position).Order());
            // The worst one would leave 4 out of reach.
            var tight = new List<QuestionUnit> { Missed(0, 1, size: 3), Missed(1, 0.1, size: 2), Missed(2, 0.1, size: 2) };
            Assert.Equal([1, 2], Take(tight, 4, prefersMissed: true, seed: seed).Units.Select(u => u.Position).Order());
        }

        // The same share: still by chance.
        var equal = Enumerable.Range(0, 4).Select(i => Missed(i, 0.5)).ToList();
        Assert.Equal(4, Enumerable.Range(0, 100).Select(seed => Take(equal, 1, prefersMissed: true, seed: seed).Units[0].Position).Distinct().Count());
    }

    [Fact]
    public void Every_question_has_the_same_chance_with_or_without_a_passage()
    {
        const int Runs = 20_000;
        var units = Units([.. Enumerable.Repeat(1, 50), 5, 5, 5]);
        var random = new Random(7);
        var counts = new int[units.Count];
        for (var run = 0; run < Runs; run++)
        {
            foreach (var unit in Pick([new Wanted(units, 10)], [], AnyRoom, false, random)[0].Units)
                counts[unit.Position]++;
        }
        // 10 of 65. The spread of one count is 0.0026, so this is four times that.
        Assert.All(counts, count => Assert.InRange((double)count / Runs, 10 / 65.0 - 0.0105, 10 / 65.0 + 0.0105));
    }
}
