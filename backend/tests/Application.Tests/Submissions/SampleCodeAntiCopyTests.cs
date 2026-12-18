using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Submissions;
using CodeForge.Application.Submissions.Dtos;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Tests.Submissions;

public class SampleCodeAntiCopyTests
{
    private const string MediumSampleCode = """
        #include <algorithm>
        #include <iostream>
        #include <vector>
        using namespace std;

        int main() {
            ios::sync_with_stdio(false);
            cin.tie(nullptr);

            int n;
            cin >> n;

            vector<int> cnt(n + 1, 0);
            for (int i = 1; i <= n; ++i) {
                for (int j = 1; j <= n; ++j) {
                    char ch;
                    cin >> ch; // Doc tung o bau chon X hoac O
                    if (ch == 'X') ++cnt[j];
                }
            }

            int maxVotes = *max_element(cnt.begin() + 1, cnt.end());
            vector<int> winners;
            for (int j = 1; j <= n; ++j) {
                if (cnt[j] == maxVotes) winners.push_back(j);
            }

            cout << winners.size() << ' ' << maxVotes << '\n';
            for (size_t i = 0; i < winners.size(); ++i) {
                if (i > 0) cout << ' ';
                cout << winners[i];
            }
            cout << '\n';
            return 0;
        }
        """;

    private const string ShortSampleCode = """
        #include <iostream>
        using namespace std;

        int main() {
            ios::sync_with_stdio(false);
            cin.tie(nullptr);

            long long n; // Dung long long vi 12 * 10^9 vuot qua gioi han int 32-bit
            cin >> n;    // Doc so luong khay trung

            cout << n * 12 << '\n'; // Tinh tong so trung va in ket qua
            return 0;
        }
        """;

    [Fact]
    public async Task Create_RejectsVerbatimCopyOfMediumHsgSampleCode()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var problem = await SeedHsgProblemAsync(db, "HSG_MED1", MediumSampleCode);
        var service = new SubmissionService(db, FakeCurrentUser.Learner);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => service.CreateAsync(
            new CreateSubmissionRequest(problem.Id, ProgrammingLanguage.Cpp, MediumSampleCode),
            CancellationToken.None));

        Assert.Contains("quá giống code mẫu", ex.Message);
    }

    [Fact]
    public async Task Create_RejectsRenamedVariablesCopyOfMediumHsgSampleCode()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var problem = await SeedHsgProblemAsync(db, "HSG_MED2", MediumSampleCode);
        var service = new SubmissionService(db, FakeCurrentUser.Learner);

        const string renamedCode = """
            #include <algorithm>
            #include <iostream>
            #include <vector>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false);
                cin.tie(nullptr);

                int m;
                cin >> m;

                vector<int> votes(m + 1, 0);
                for (int r = 1; r <= m; ++r) {
                    for (int c = 1; c <= m; ++c) {
                        char cell;
                        cin >> cell;
                        if (cell == 'X') ++votes[c];
                    }
                }

                int best = *max_element(votes.begin() + 1, votes.end());
                vector<int> res;
                for (int c = 1; c <= m; ++c) {
                    if (votes[c] == best) res.push_back(c);
                }

                cout << res.size() << ' ' << best << '\n';
                for (size_t k = 0; k < res.size(); ++k) {
                    if (k > 0) cout << ' ';
                    cout << res[k];
                }
                cout << '\n';
                return 0;
            }
            """;

        await Assert.ThrowsAsync<BadRequestException>(() => service.CreateAsync(
            new CreateSubmissionRequest(problem.Id, ProgrammingLanguage.Cpp, renamedCode),
            CancellationToken.None));
    }

    [Fact]
    public async Task Create_AllowsIndependentlyWrittenSolutionOnMediumHsgProblem()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var problem = await SeedHsgProblemAsync(db, "HSG_MED3", MediumSampleCode);
        var service = new SubmissionService(db, FakeCurrentUser.Learner);

        const string independentCode = """
            #include <iostream>
            #include <vector>
            using namespace std;

            int main() {
                int n;
                if (!(cin >> n)) return 0;
                vector<string> grid(n);
                for (int i = 0; i < n; ++i) cin >> grid[i];

                int bestScore = -1;
                vector<int> bestCols;
                for (int col = 0; col < n; ++col) {
                    int score = 0;
                    for (int row = 0; row < n; ++row) {
                        if (grid[row][col] == 'X') score++;
                    }
                    if (score > bestScore) {
                        bestScore = score;
                        bestCols.clear();
                        bestCols.push_back(col + 1);
                    } else if (score == bestScore) {
                        bestCols.push_back(col + 1);
                    }
                }

                cout << bestCols.size() << ' ' << bestScore << '\n';
                for (int idx : bestCols) cout << idx << ' ';
                return 0;
            }
            """;

        var created = await service.CreateAsync(
            new CreateSubmissionRequest(problem.Id, ProgrammingLanguage.Cpp, independentCode),
            CancellationToken.None);

        Assert.Equal(SubmissionStatus.Pending, created.Status);
    }

    [Fact]
    public async Task Create_AllowsShortCleanSolutionButRejectsShortSolutionWithSampleComments()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var problem = await SeedHsgProblemAsync(db, "HSG_EGGS", ShortSampleCode);
        var service = new SubmissionService(db, FakeCurrentUser.Learner);

        const string cleanShortSolution = """
            #include <iostream>
            int main() {
                long long trays;
                std::cin >> trays;
                std::cout << trays * 12 << '\n';
                return 0;
            }
            """;

        var created = await service.CreateAsync(
            new CreateSubmissionRequest(problem.Id, ProgrammingLanguage.Cpp, cleanShortSolution),
            CancellationToken.None);
        Assert.Equal(SubmissionStatus.Pending, created.Status);

        await Assert.ThrowsAsync<BadRequestException>(() => service.CreateAsync(
            new CreateSubmissionRequest(problem.Id, ProgrammingLanguage.Cpp, ShortSampleCode),
            CancellationToken.None));
    }

    [Fact]
    public async Task Create_ExemptsAdminAndProblemOwnerFromAntiCopyCheck()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var problem = await SeedHsgProblemAsync(db, "HSG_EXEMPT", MediumSampleCode);

        var adminService = new SubmissionService(db, FakeCurrentUser.Admin);
        var adminSubmission = await adminService.CreateAsync(
            new CreateSubmissionRequest(problem.Id, ProgrammingLanguage.Cpp, MediumSampleCode),
            CancellationToken.None);
        Assert.Equal(SubmissionStatus.Pending, adminSubmission.Status);

        var ownerService = new SubmissionService(db, FakeCurrentUser.Author);
        var ownerSubmission = await ownerService.CreateAsync(
            new CreateSubmissionRequest(problem.Id, ProgrammingLanguage.Cpp, MediumSampleCode),
            CancellationToken.None);
        Assert.Equal(SubmissionStatus.Pending, ownerSubmission.Status);
    }

    [Fact]
    public async Task Create_DoesNotBlockSampleCopyOnNonHsgCourses()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var sum2 = db.Problems.Single(p => p.Id == SeedIds.Sum2Problem);
        sum2.StatementMarkdown += $"\n\n## Code mẫu C++17 tham khảo\n```cpp\n{MediumSampleCode}\n```\n";
        await db.SaveChangesAsync();

        var service = new SubmissionService(db, FakeCurrentUser.Learner);
        var created = await service.CreateAsync(
            new CreateSubmissionRequest(SeedIds.Sum2Problem, ProgrammingLanguage.Cpp, MediumSampleCode),
            CancellationToken.None);

        Assert.Equal(SubmissionStatus.Pending, created.Status);
    }

    private static async Task<Problem> SeedHsgProblemAsync(
        CodeForge.Infrastructure.Persistence.AppDbContext db,
        string code,
        string sampleCode)
    {
        var course = new Course
        {
            Title = "Luyện thi Học sinh giỏi Tin học & Thuật toán",
            Slug = SubmissionService.AntiCopyCourseSlug,
            Description = "HSG course",
            Status = CourseStatus.Published,
            OwnerId = SeedIds.Author,
        };
        var chapter = new Chapter
        {
            Course = course,
            Title = "Chương 1",
            OrderIndex = 1,
        };
        var problem = new Problem
        {
            OwnerId = SeedIds.Author,
            Code = code,
            Title = $"Problem {code}",
            StatementMarkdown = $"Đề bài\n\n## Code mẫu C++17 tham khảo\n```cpp\n{sampleCode}\n```\n",
            Difficulty = Difficulty.Medium,
            TimeLimitMs = 1000,
            MemoryLimitKb = 262144,
            IsPublic = true,
            TestCases =
            [
                new TestCase { Input = "1\nX\n", ExpectedOutput = "1 1\n", IsSample = true, OrderIndex = 1 },
            ],
        };
        var lesson = new Lesson
        {
            Chapter = chapter,
            Title = $"Bài {code}",
            ContentMarkdown = "Lý thuyết",
            Problem = problem,
            OrderIndex = 1,
        };

        db.Courses.Add(course);
        db.Chapters.Add(chapter);
        db.Problems.Add(problem);
        db.Lessons.Add(lesson);
        await db.SaveChangesAsync();
        return problem;
    }
}
