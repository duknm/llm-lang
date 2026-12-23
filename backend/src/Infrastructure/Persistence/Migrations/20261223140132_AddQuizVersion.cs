using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Llm.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddQuizVersion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "version",
                table: "quizzes",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "version",
                table: "quizzes");
        }
    }
}
