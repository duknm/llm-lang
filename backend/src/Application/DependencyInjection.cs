// LỊCH SỬ THAY ĐỔI
// 2027-01-01: đăng ký QuizMixService, Random
// 2026-12-31: đăng ký MistakeService
// 2026-12-30: đăng ký ImageService
// 2026-12-29: đăng ký AssignmentService, AssignmentManageService
// 2026-12-23: đăng ký CourseProgressService
// 2026-12-23: đăng ký LessonWordManageService
// 2026-12-23: đăng ký QuizService, QuizManageService
// 2026-12-23: đăng ký VocabularyService, ReviewService
// 2026-12-23: đăng ký AdminBootstrapper
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ đăng ký service bài tập, bình luận, chấm code, nộp bài, bảng xếp hạng

using Llm.Application.Assignments;
using Llm.Application.Auth;
using Llm.Application.Courses;
using Llm.Application.Dashboard;
using Llm.Application.Images;
using Llm.Application.Lessons;
using Llm.Application.Mistakes;
using Llm.Application.Quizzes;
using Llm.Application.Reviews;
using Llm.Application.Users;
using Llm.Application.Vocabulary;
using Llm.Domain.Entities;
using FluentValidation;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Llm.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services, IConfiguration config)
    {
        services.AddOptions<JwtOptions>()
            .Bind(config.GetSection(JwtOptions.SectionName))
            .Validate(o => o.Secret.Length >= 32, "Jwt:Secret is missing or shorter than 32 characters.")
            .ValidateOnStart();

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(Random.Shared);
        services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        services.AddSingleton<JwtTokenGenerator>();
        services.AddValidatorsFromAssemblyContaining<AuthService>();

        services.AddScoped<AuthService>();
        services.AddScoped<AdminBootstrapper>();
        services.AddScoped<CourseService>();
        services.AddScoped<CourseManageService>();
        services.AddScoped<CourseProgressService>();
        services.AddScoped<LessonService>();
        services.AddScoped<LessonWordManageService>();
        services.AddScoped<QuizService>();
        services.AddScoped<QuizManageService>();
        services.AddScoped<QuizMixService>();
        services.AddScoped<AssignmentService>();
        services.AddScoped<AssignmentManageService>();
        services.AddScoped<MistakeService>();
        services.AddScoped<ManageStatsService>();
        services.AddScoped<UserProfileService>();
        services.AddScoped<VocabularyService>();
        services.AddScoped<ReviewService>();
        services.AddScoped<ImageService>();

        return services;
    }
}
