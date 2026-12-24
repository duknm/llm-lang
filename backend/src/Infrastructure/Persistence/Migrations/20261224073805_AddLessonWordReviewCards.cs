using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Llm.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddLessonWordReviewCards : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<Guid>(
                name: "word_id",
                table: "review_cards",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<Guid>(
                name: "lesson_word_id",
                table: "review_cards",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_review_cards_lesson_word_id",
                table: "review_cards",
                column: "lesson_word_id");

            migrationBuilder.CreateIndex(
                name: "ix_review_cards_user_id_lesson_word_id",
                table: "review_cards",
                columns: new[] { "user_id", "lesson_word_id" },
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_review_cards_one_word",
                table: "review_cards",
                sql: "num_nonnulls(word_id, lesson_word_id) = 1");

            migrationBuilder.AddForeignKey(
                name: "fk_review_cards_lesson_words_lesson_word_id",
                table: "review_cards",
                column: "lesson_word_id",
                principalTable: "lesson_words",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // The old schema cannot hold cards of lesson words. Their review_logs go with them (cascade).
            migrationBuilder.Sql("DELETE FROM review_cards WHERE lesson_word_id IS NOT NULL;");

            migrationBuilder.DropForeignKey(
                name: "fk_review_cards_lesson_words_lesson_word_id",
                table: "review_cards");

            migrationBuilder.DropIndex(
                name: "ix_review_cards_lesson_word_id",
                table: "review_cards");

            migrationBuilder.DropIndex(
                name: "ix_review_cards_user_id_lesson_word_id",
                table: "review_cards");

            migrationBuilder.DropCheckConstraint(
                name: "ck_review_cards_one_word",
                table: "review_cards");

            migrationBuilder.DropColumn(
                name: "lesson_word_id",
                table: "review_cards");

            migrationBuilder.AlterColumn<Guid>(
                name: "word_id",
                table: "review_cards",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);
        }
    }
}
