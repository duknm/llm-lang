// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thẻ trỏ tới một trong hai: Word hoặc LessonWord
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Llm.Infrastructure.Persistence.Configurations;

public class ReviewCardConfiguration : IEntityTypeConfiguration<ReviewCard>
{
    public void Configure(EntityTypeBuilder<ReviewCard> builder)
    {
        builder.ToTable(t => t.HasCheckConstraint("ck_review_cards_one_word", "num_nonnulls(word_id, lesson_word_id) = 1"));
        builder.HasIndex(c => new { c.UserId, c.WordId }).IsUnique();
        builder.HasIndex(c => new { c.UserId, c.LessonWordId }).IsUnique();
        builder.HasIndex(c => new { c.UserId, c.DueAt });
        builder.Property(c => c.Reps).IsConcurrencyToken();

        builder.HasOne(c => c.User).WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        // Restrict: removing a word must never silently erase learners' progress.
        builder.HasOne(c => c.Word).WithMany().HasForeignKey(c => c.WordId).OnDelete(DeleteBehavior.Restrict);
        // Cascade: an author can delete a word, a lesson or a course that learners already review.
        builder.HasOne(c => c.LessonWord).WithMany().HasForeignKey(c => c.LessonWordId).OnDelete(DeleteBehavior.Cascade);
    }
}
