using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Llm.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCourseVisibility : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "invite_code",
                table: "courses",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "visibility",
                table: "courses",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Public");

            migrationBuilder.CreateIndex(
                name: "ix_courses_invite_code",
                table: "courses",
                column: "invite_code",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_courses_private_has_code",
                table: "courses",
                sql: "visibility <> 'Private' OR invite_code IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_courses_invite_code",
                table: "courses");

            migrationBuilder.DropCheckConstraint(
                name: "ck_courses_private_has_code",
                table: "courses");

            migrationBuilder.DropColumn(
                name: "invite_code",
                table: "courses");

            migrationBuilder.DropColumn(
                name: "visibility",
                table: "courses");
        }
    }
}
