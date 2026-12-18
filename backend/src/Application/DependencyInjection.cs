using CodeForge.Application.Auth;
using CodeForge.Application.Comments;
using CodeForge.Application.Courses;
using CodeForge.Application.Dashboard;
using CodeForge.Application.Judging;
using CodeForge.Application.Leaderboard;
using CodeForge.Application.Lessons;
using CodeForge.Application.Problems;
using CodeForge.Application.Submissions;
using CodeForge.Application.Users;
using CodeForge.Domain.Entities;
using FluentValidation;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace CodeForge.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services, IConfiguration config)
    {
        services.AddOptions<JwtOptions>()
            .Bind(config.GetSection(JwtOptions.SectionName))
            .Validate(o => o.Secret.Length >= 32, "Jwt:Secret is missing or shorter than 32 characters.")
            .ValidateOnStart();

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        services.AddSingleton<JwtTokenGenerator>();
        services.AddValidatorsFromAssemblyContaining<AuthService>();

        services.AddScoped<AuthService>();
        services.AddScoped<CommentService>();
        services.AddScoped<CourseService>();
        services.AddScoped<CourseManageService>();
        services.AddScoped<LeaderboardService>();
        services.AddScoped<LessonService>();
        services.AddScoped<ManageStatsService>();
        services.AddScoped<ProblemService>();
        services.AddScoped<ProblemManageService>();
        services.AddScoped<RunService>();
        services.AddScoped<SubmissionService>();
        services.AddScoped<SubmissionJudge>();
        services.AddScoped<UserProfileService>();

        return services;
    }
}
