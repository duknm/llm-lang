using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Llm.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddLessonWords : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "word_text",
                table: "quiz_questions",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "word_text",
                table: "quiz_attempt_answers",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "lesson_word_sets",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    lesson_id = table.Column<Guid>(type: "uuid", nullable: false),
                    version = table.Column<int>(type: "integer", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lesson_word_sets", x => x.id);
                    table.ForeignKey(
                        name: "fk_lesson_word_sets_lessons_lesson_id",
                        column: x => x.lesson_id,
                        principalTable: "lessons",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "lesson_words",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    lesson_id = table.Column<Guid>(type: "uuid", nullable: false),
                    order_index = table.Column<int>(type: "integer", nullable: false),
                    text = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    text_alt = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    reading = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    meaning_vi = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    example = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lesson_words", x => x.id);
                    table.ForeignKey(
                        name: "fk_lesson_words_lessons_lesson_id",
                        column: x => x.lesson_id,
                        principalTable: "lessons",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_lesson_word_sets_lesson_id",
                table: "lesson_word_sets",
                column: "lesson_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_lesson_words_lesson_id_order_index",
                table: "lesson_words",
                columns: new[] { "lesson_id", "order_index" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "lesson_word_sets");

            migrationBuilder.DropTable(
                name: "lesson_words");

            migrationBuilder.DropColumn(
                name: "word_text",
                table: "quiz_questions");

            migrationBuilder.DropColumn(
                name: "word_text",
                table: "quiz_attempt_answers");
        }
    }
}
