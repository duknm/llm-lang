// LỊCH SỬ THAY ĐỔI
// 2026-12-23: bỏ kết nối rảnh trong pool trước khi Neon ngủ; chuỗi kết nối sai không làm lộ nội dung
// 2026-12-23: đăng ký ReferenceDataLoader
// 2026-12-23: đăng ký DbInitializer
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ đăng ký IJudgeClient (Docker / LocalProcess)

using Llm.Application.Abstractions;
using Llm.Infrastructure.Persistence;
using Llm.Infrastructure.Persistence.ReferenceData;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Llm.Infrastructure;

public static class DependencyInjection
{
    public const string ConnectionStringName = "Default";

    /// <summary>
    /// Seconds. Neon suspends after 5 minutes without queries and cuts every open connection. The pool must have dropped
    /// its idle ones by then, or the next request gets a dead connection and fails.
    /// </summary>
    private const int DefaultConnectionIdleLifetime = 60;

    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        // May be null at design time (dotnet ef migrations add); Program checks it before serving requests.
        var connectionString = NormalizeConnectionString(config.GetConnectionString(ConnectionStringName));

        services.AddDbContext<AppDbContext>(options => options
            .UseNpgsql(connectionString)
            .UseSnakeCaseNamingConvention());
        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());
        services.AddScoped<DbSeeder>();
        services.AddScoped<ReferenceDataLoader>();
        services.AddScoped<DbInitializer>();

        return services;
    }

    /// <summary>
    /// Converts postgres:// or postgresql:// URIs (e.g. from Neon or Supabase) into Npgsql key-value form, and makes the
    /// pool drop idle connections early unless the string sets that itself.
    /// </summary>
    public static string? NormalizeConnectionString(string? connectionString)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
            return connectionString;

        NpgsqlConnectionStringBuilder builder;
        try
        {
            builder = Parse(connectionString.Trim());
        }
        catch (Exception e) when (e is ArgumentException or FormatException)
        {
            // Without the original error: it can quote a part of the string, e.g. of a password with an unquoted ';'.
            throw new InvalidOperationException(
                "ConnectionStrings__Default is not a valid PostgreSQL connection string (see .env.example).");
        }

        // Npgsql rejects an idle lifetime below the pruning interval, which may have been set on its own.
        if (!builder.Keys.Contains("Connection Idle Lifetime"))
            builder.ConnectionIdleLifetime = Math.Max(DefaultConnectionIdleLifetime, builder.ConnectionPruningInterval);

        return builder.ConnectionString;
    }

    private static NpgsqlConnectionStringBuilder Parse(string trimmed)
    {
        if (!trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            && !trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return new NpgsqlConnectionStringBuilder(trimmed);
        }

        var uri = new Uri(trimmed);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.Trim('/')),
            SslMode = SslMode.Require,
        };

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            var parts = uri.UserInfo.Split(':', 2);
            builder.Username = Uri.UnescapeDataString(parts[0]);
            if (parts.Length > 1)
                builder.Password = Uri.UnescapeDataString(parts[1]);
        }

        if (!string.IsNullOrEmpty(uri.Query))
        {
            foreach (var pair in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
            {
                var kv = pair.Split('=', 2);
                var key = Uri.UnescapeDataString(kv[0]).Trim().ToLowerInvariant();
                var value = kv.Length > 1 ? Uri.UnescapeDataString(kv[1]).Trim() : string.Empty;

                if (key == "sslmode" && Enum.TryParse<SslMode>(value.Replace("-", string.Empty, StringComparison.Ordinal), true, out var sslMode))
                    builder.SslMode = sslMode;
                else if (key == "channel_binding" && Enum.TryParse<ChannelBinding>(value.Replace("-", string.Empty, StringComparison.Ordinal), true, out var channelBinding))
                    builder.ChannelBinding = channelBinding;
            }
        }

        return builder;
    }
}
