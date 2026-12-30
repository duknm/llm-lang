using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Llm.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAssignments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_quiz_attempts_user_id_quiz_id",
                table: "quiz_attempts");

            migrationBuilder.AlterColumn<Guid>(
                name: "lesson_id",
                table: "quizzes",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<Guid>(
                name: "assignment_id",
                table: "quizzes",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "client_id",
                table: "quiz_attempts",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "number",
                table: "quiz_attempts",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "assignments",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    course_id = table.Column<Guid>(type: "uuid", nullable: false),
                    title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    note = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    due_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    max_attempts = table.Column<int>(type: "integer", nullable: true),
                    allow_late = table.Column<bool>(type: "boolean", nullable: false),
                    show_answers_after_due = table.Column<bool>(type: "boolean", nullable: false),
                    is_for_whole_class = table.Column<bool>(type: "boolean", nullable: false),
                    assigned_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    version = table.Column<int>(type: "integer", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_assignments", x => x.id);
                    table.ForeignKey(
                        name: "fk_assignments_courses_course_id",
                        column: x => x.course_id,
                        principalTable: "courses",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "assignment_learners",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    assignment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    is_assigned = table.Column<bool>(type: "boolean", nullable: false),
                    due_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_assignment_learners", x => x.id);
                    table.ForeignKey(
                        name: "fk_assignment_learners_assignments_assignment_id",
                        column: x => x.assignment_id,
                        principalTable: "assignments",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_assignment_learners_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_quizzes_assignment_id",
                table: "quizzes",
                column: "assignment_id",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_quizzes_one_owner",
                table: "quizzes",
                sql: "num_nonnulls(lesson_id, assignment_id) = 1");

            migrationBuilder.CreateIndex(
                name: "ix_quiz_attempts_user_id_quiz_id_client_id",
                table: "quiz_attempts",
                columns: new[] { "user_id", "quiz_id", "client_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_quiz_attempts_user_id_quiz_id_number",
                table: "quiz_attempts",
                columns: new[] { "user_id", "quiz_id", "number" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_assignment_learners_assignment_id_user_id",
                table: "assignment_learners",
                columns: new[] { "assignment_id", "user_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_assignment_learners_user_id",
                table: "assignment_learners",
                column: "user_id");

            migrationBuilder.CreateIndex(
                name: "ix_assignments_course_id",
                table: "assignments",
                column: "course_id");

            migrationBuilder.AddForeignKey(
                name: "fk_quizzes_assignments_assignment_id",
                table: "quizzes",
                column: "assignment_id",
                principalTable: "assignments",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Written by hand: these quizzes have no lesson to go back to. Their questions and attempts go by cascade.
            migrationBuilder.Sql("DELETE FROM quizzes WHERE lesson_id IS NULL;");

            migrationBuilder.DropForeignKey(
                name: "fk_quizzes_assignments_assignment_id",
                table: "quizzes");

            migrationBuilder.DropTable(
                name: "assignment_learners");

            migrationBuilder.DropTable(
                name: "assignments");

            migrationBuilder.DropIndex(
                name: "ix_quizzes_assignment_id",
                table: "quizzes");

            migrationBuilder.DropCheckConstraint(
                name: "ck_quizzes_one_owner",
                table: "quizzes");

            migrationBuilder.DropIndex(
                name: "ix_quiz_attempts_user_id_quiz_id_client_id",
                table: "quiz_attempts");

            migrationBuilder.DropIndex(
                name: "ix_quiz_attempts_user_id_quiz_id_number",
                table: "quiz_attempts");

            migrationBuilder.DropColumn(
                name: "assignment_id",
                table: "quizzes");

            migrationBuilder.DropColumn(
                name: "client_id",
                table: "quiz_attempts");

            migrationBuilder.DropColumn(
                name: "number",
                table: "quiz_attempts");

            migrationBuilder.AlterColumn<Guid>(
                name: "lesson_id",
                table: "quizzes",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_quiz_attempts_user_id_quiz_id",
                table: "quiz_attempts",
                columns: new[] { "user_id", "quiz_id" });
        }
    }
}
