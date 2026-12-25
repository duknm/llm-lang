// LỊCH SỬ THAY ĐỔI
// 2026-12-25: rate limiter đứng sau authentication để đếm theo tài khoản; chuyển cấu hình JWT sang JwtAuthentication
// 2026-12-23: thêm CORS cho frontend ở origin khác
// 2026-12-23: dùng DbInitializer (AutoMigrate không còn seed), thêm forwarded headers và rate limit đăng nhập / đăng ký
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: gỡ JudgeWorker, rate limiter run/submit/comment, nạp khóa từ SQL (Database:ImportCourses) và phục vụ SPA từ wwwroot

using System.Text.Json.Serialization;
using Llm.Api.Auth;
using Llm.Api.Cors;
using Llm.Api.ErrorHandling;
using Llm.Api.RateLimiting;
using Llm.Api.Validation;
using Llm.Application;
using Llm.Application.Abstractions;
using Llm.Infrastructure;
using Llm.Infrastructure.Persistence;
using Microsoft.OpenApi;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((context, logger) => logger.ReadFrom.Configuration(context.Configuration));

builder.Services
    .AddApplication(builder.Configuration)
    .AddInfrastructure(builder.Configuration);

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();

builder.Services
    .AddControllers(options => options.Filters.Add<ValidationFilter>())
    .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddApiProblemDetails();

builder.Services.AddJwtAuthentication();
builder.Services.AddAuthRateLimiting(builder.Configuration);
builder.Services.AddFrontendCors(builder.Configuration);

builder.Services.AddHealthChecks();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
    });
    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = [],
    });
});

var app = builder.Build();

if (string.IsNullOrWhiteSpace(app.Configuration.GetConnectionString(Llm.Infrastructure.DependencyInjection.ConnectionStringName)))
{
    throw new InvalidOperationException(
        "ConnectionStrings:Default is not set. Set it with dotnet user-secrets or the ConnectionStrings__Default environment variable (see .env.example).");
}

// Restores the client address before anything reads it (see AuthRateLimiting).
app.UseForwardedHeaders();

// Before everything that can answer a request, so every error response has the CORS headers (see FrontendCors).
app.UseFrontendCors();

// Request logging goes before the exception handler so it records the final status code set by the exception handler.
app.UseSerilogRequestLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

using (var scope = app.Services.CreateScope())
{
    await scope.ServiceProvider.GetRequiredService<DbInitializer>().InitializeAsync(CancellationToken.None);
}

// After authentication, because joining a course is counted per account. Authentication itself never rejects a request,
// so logins and registrations are still all counted.
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health");

app.Run();
