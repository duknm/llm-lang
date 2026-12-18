// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.*, chuỗi kết nối mẫu dùng llm
// 2026-12-18: tách khỏi CloudDeploymentTests (thư mục Judging); bỏ ca chọn judge client, giữ ca chuẩn hóa connection string

using Npgsql;

namespace Llm.Application.Tests.Infrastructure;

public class ConnectionStringTests
{
    [Fact]
    public void NormalizeConnectionString_LeavesKeyValueConnectionStringUnchanged()
    {
        const string input = "Host=postgres;Database=llm;Username=llm;Password=secret";
        Assert.Equal(input, Llm.Infrastructure.DependencyInjection.NormalizeConnectionString(input));
    }

    [Fact]
    public void NormalizeConnectionString_ConvertsNeonPostgresUriWithSpecialChars()
    {
        const string neonUri =
            "postgresql://neondb_owner:p%40ss%3A123@ep-cool-rain.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

        var normalized = Llm.Infrastructure.DependencyInjection.NormalizeConnectionString(neonUri);
        var builder = new NpgsqlConnectionStringBuilder(normalized);

        Assert.Equal("ep-cool-rain.us-east-2.aws.neon.tech", builder.Host);
        Assert.Equal(5432, builder.Port);
        Assert.Equal("neondb", builder.Database);
        Assert.Equal("neondb_owner", builder.Username);
        Assert.Equal("p@ss:123", builder.Password);
        Assert.Equal(SslMode.Require, builder.SslMode);
        Assert.Equal(ChannelBinding.Require, builder.ChannelBinding);
    }
}
