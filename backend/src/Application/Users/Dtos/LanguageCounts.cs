namespace CodeForge.Application.Users.Dtos;

/// <summary>One property per language so the JSON always has all four keys: c, cpp, python, java.</summary>
public record LanguageCounts(int C, int Cpp, int Python, int Java);
