namespace CodeForge.Application.Common;

public class PageQuery
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;

    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = DefaultPageSize;

    /// <summary>Page clamped to at least 1.</summary>
    public int SafePage => Math.Max(1, Page);

    /// <summary>PageSize clamped to [1, MaxPageSize].</summary>
    public int SafePageSize => Math.Clamp(PageSize, 1, MaxPageSize);
}
