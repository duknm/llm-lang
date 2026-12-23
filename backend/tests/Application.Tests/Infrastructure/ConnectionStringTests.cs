// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm ca thời gian giữ kết nối rảnh và chuỗi sai không lộ mật khẩu
// 2026-12-18: đổi namespace sang Llm.*, chuỗi kết nối mẫu dùng llm
// 2026-12-18: tách khỏi CloudDeploymentTests (thư mục Judging); bỏ ca chọn judge client, giữ ca chuẩn hóa connection string

using Npgsql;

namespace Llm.Application.Tests.Infrastructure;

public class ConnectionStringTests
{
    [Fact]
    public void NormalizeConnectionString_KeepsKeyValueSettings()
    {
        var builder = Normalize("Host=postgres;Database=llm;Username=llm;Password='a;b=c';Maximum Pool Size=7");

        Assert.Equal("postgres", builder.Host);
        Assert.Equal("llm", builder.Database);
        Assert.Equal("llm", builder.Username);
        Assert.Equal("a;b=c", builder.Password);
        Assert.Equal(7, builder.MaxPoolSize);
    }

    [Theory]
    [InlineData("Host=postgres;Database=llm", 60, 10)]
    [InlineData("postgresql://llm:secret@db.example.com/llm?sslmode=require", 60, 10)]
    [InlineData("Host=postgres;Connection Idle Lifetime=200", 200, 10)]
    [InlineData("Host=postgres;ConnectionIdleLifetime=300", 300, 10)]
    [InlineData("Host=postgres;connection idle lifetime=0;Connection Pruning Interval=5", 0, 5)]
    [InlineData("Host=postgres;Connection Pruning Interval=20", 60, 20)]
    [InlineData("Host=postgres;Connection Pruning Interval=120", 120, 120)]
    public void NormalizeConnectionString_DropsIdleConnectionsEarly_UnlessSet(string input, int idleLifetime, int pruningInterval)
    {
        var builder = Normalize(input);

        Assert.Equal(idleLifetime, builder.ConnectionIdleLifetime);
        Assert.Equal(pruningInterval, builder.ConnectionPruningInterval);
    }

    [Theory]
    [InlineData("Host=postgres;Password=abc;hunter2=x")]
    [InlineData("Host=postgres;Password=abc;hunter2")]
    [InlineData("Host=postgres;Port=hunter2")]
    [InlineData("postgresql://llm:hunter2@:bad:/llm")]
    public void NormalizeConnectionString_DoesNotQuoteAnInvalidString(string input)
    {
        var error = Assert.Throws<InvalidOperationException>(() => Normalize(input));

        Assert.Contains("ConnectionStrings__Default", error.Message);
        Assert.DoesNotContain("hunter2", error.ToString());
    }

    private static NpgsqlConnectionStringBuilder Normalize(string input) =>
        new(Llm.Infrastructure.DependencyInjection.NormalizeConnectionString(input));

    [Fact]
    public void NormalizeConnectionString_ConvertsNeonPostgresUriWithSpecialChars()
    {
        const string neonUri =
            "postgresql://neondb_owner:p%40ss%3A123@ep-cool-rain.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

        var builder = Normalize(neonUri);

        Assert.Equal("ep-cool-rain.us-east-2.aws.neon.tech", builder.Host);
        Assert.Equal(5432, builder.Port);
        Assert.Equal("neondb", builder.Database);
        Assert.Equal("neondb_owner", builder.Username);
        Assert.Equal("p@ss:123", builder.Password);
        Assert.Equal(SslMode.Require, builder.SslMode);
        Assert.Equal(ChannelBinding.Require, builder.ChannelBinding);
    }
}
