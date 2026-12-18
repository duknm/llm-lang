using System.Data;
using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using CodeForge.Api.Auth;
using CodeForge.Api.ErrorHandling;
using CodeForge.Api.Judging;
using CodeForge.Api.Validation;
using CodeForge.Application;
using CodeForge.Application.Abstractions;
using CodeForge.Application.Auth;
using CodeForge.Infrastructure;
using CodeForge.Infrastructure.Persistence;
using CodeForge.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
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

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((options, jwt) =>
    {
        options.MapInboundClaims = false;
        options.Events = new JwtBearerEvents { OnTokenValidated = CurrentUser.RefreshRoleAsync };
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = jwt.Value.Issuer,
            ValidAudience = jwt.Value.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Value.Secret)),
            NameClaimType = "name",
            RoleClaimType = "role",
            ClockSkew = TimeSpan.FromMinutes(1),
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddHostedService<JudgeWorker>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("run-code", context => PerUserLimit(context, 10));
    options.AddPolicy("submit-code", context => PerUserLimit(context, 5));
    options.AddPolicy("comment", context => PerUserLimit(context, 10));
});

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

if (string.IsNullOrWhiteSpace(app.Configuration.GetConnectionString(CodeForge.Infrastructure.DependencyInjection.ConnectionStringName)))
{
    throw new InvalidOperationException(
        "ConnectionStrings:Default is not set. Set it with dotnet user-secrets or the ConnectionStrings__Default environment variable (see .env.example).");
}

var spaIndexPath = Path.Combine(
    app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot"),
    "index.html");
var hasSpaAssets = File.Exists(spaIndexPath);
if (hasSpaAssets)
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
}

// Request logging goes first so it records the final status code set by the exception handler.
app.UseSerilogRequestLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

var shouldAutoMigrate = app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Database:AutoMigrate");
var shouldImportCourses = app.Configuration.GetValue<bool>("Database:ImportCourses");
if (shouldAutoMigrate || shouldImportCourses)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

    if (shouldAutoMigrate)
    {
        await db.Database.MigrateAsync();
        await scope.ServiceProvider.GetRequiredService<DbSeeder>().SeedAsync(CancellationToken.None);
    }

    if (shouldImportCourses)
    {
        var dataDir = Path.Combine(app.Environment.ContentRootPath, "data");
        (string Slug, string FileName)[] courseScripts =
        [
            ("ky-thuat-lap-trinh-co-ban-voi-c", "c-course-practice.sql"),
            ("luyen-thi-hsg-tin-hoc", "hsg-algorithms-course.sql"),
        ];

        foreach (var (slug, fileName) in courseScripts)
        {
            var scriptPath = Path.Combine(dataDir, fileName);
            if (!File.Exists(scriptPath) || await db.Courses.AnyAsync(c => c.Slug == slug))
                continue;

            var sql = await File.ReadAllTextAsync(scriptPath, Encoding.UTF8);
            var conn = db.Database.GetDbConnection();
            if (conn.State != ConnectionState.Open)
                await conn.OpenAsync();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = sql;
            cmd.CommandTimeout = 120;
            await cmd.ExecuteNonQueryAsync();
        }
    }
}

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();
app.MapHealthChecks("/health");
if (hasSpaAssets)
{
    app.MapFallbackToFile("{*path:regex(^(?!api(?:/|$)|health(?:/|$)|swagger(?:/|$)).*)}", "index.html");
}

app.Run();

static RateLimitPartition<string> PerUserLimit(HttpContext context, int requestsPerMinute) =>
    RateLimitPartition.GetFixedWindowLimiter(context.User.FindFirst("sub")?.Value ?? "anonymous",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = requestsPerMinute,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
        });
