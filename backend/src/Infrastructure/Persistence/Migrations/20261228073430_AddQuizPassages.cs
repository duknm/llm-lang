using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Llm.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddQuizPassages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "time_limit_minutes",
                table: "quizzes",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "passage_id",
                table: "quiz_questions",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "quiz_passages",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    quiz_id = table.Column<Guid>(type: "uuid", nullable: false),
                    title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    content = table.Column<string>(type: "character varying(10000)", maxLength: 10000, nullable: false),
                    source = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_quiz_passages", x => x.id);
                    table.ForeignKey(
                        name: "fk_quiz_passages_quizzes_quiz_id",
                        column: x => x.quiz_id,
                        principalTable: "quizzes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_quiz_questions_passage_id",
                table: "quiz_questions",
                column: "passage_id");

            migrationBuilder.CreateIndex(
                name: "ix_quiz_passages_quiz_id",
                table: "quiz_passages",
                column: "quiz_id");

            migrationBuilder.AddForeignKey(
                name: "fk_quiz_questions_quiz_passages_passage_id",
                table: "quiz_questions",
                column: "passage_id",
                principalTable: "quiz_passages",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_quiz_questions_quiz_passages_passage_id",
                table: "quiz_questions");

            migrationBuilder.DropTable(
                name: "quiz_passages");

            migrationBuilder.DropIndex(
                name: "ix_quiz_questions_passage_id",
                table: "quiz_questions");

            migrationBuilder.DropColumn(
                name: "time_limit_minutes",
                table: "quizzes");

            migrationBuilder.DropColumn(
                name: "passage_id",
                table: "quiz_questions");
        }
    }
}
