namespace CodeForge.Domain.Entities;

public abstract class Entity
{
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>UTC. Filled in by AppDbContext.SaveChangesAsync.</summary>
    public DateTime CreatedAt { get; set; }

    /// <summary>UTC. Filled in by AppDbContext.SaveChangesAsync.</summary>
    public DateTime? UpdatedAt { get; set; }
}
