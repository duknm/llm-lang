namespace CodeForge.Domain.Entities;

public class Chapter : Entity
{
    public Guid CourseId { get; set; }
    public Course Course { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public int OrderIndex { get; set; }

    public List<Lesson> Lessons { get; set; } = [];
}
