namespace CodeForge.Application.Tests.TestSupport;

/// <summary>Fixed ids from Infrastructure/Persistence/Seed/SeedData.cs.</summary>
public static class SeedIds
{
    public static readonly Guid Admin = Guid.Parse("10000000-0000-0000-0000-000000000001");
    public static readonly Guid Author = Guid.Parse("10000000-0000-0000-0000-000000000002");
    public static readonly Guid Learner = Guid.Parse("10000000-0000-0000-0000-000000000003");
    public static readonly Guid Author2 = Guid.Parse("10000000-0000-0000-0000-000000000006");

    public static readonly Guid CppCourse = Guid.Parse("20000000-0000-0000-0000-000000000001");
    public static readonly Guid PythonChapter1 = Guid.Parse("30000000-0000-0000-0000-000000000004");

    public static readonly Guid CppLesson1 = Guid.Parse("40000000-0000-0000-0000-000000000001");
    public static readonly Guid CppLesson2 = Guid.Parse("40000000-0000-0000-0000-000000000002");

    public static readonly Guid HelloProblem = Guid.Parse("50000000-0000-0000-0000-000000000001");
    public static readonly Guid Sum2Problem = Guid.Parse("50000000-0000-0000-0000-000000000002");

    public const string CppCourseSlug = "cpp-co-ban";
    public const string PythonCourseSlug = "python-co-ban";
    public const string DraftCourseSlug = "cau-truc-du-lieu-nang-cao";
}
