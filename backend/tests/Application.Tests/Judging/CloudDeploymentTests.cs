using CodeForge.Application.Abstractions;
using CodeForge.Infrastructure;
using CodeForge.Infrastructure.Judging;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace CodeForge.Application.Tests.Judging;

public class CloudDeploymentTests
{
    [Fact]
    public void NormalizeConnectionString_LeavesKeyValueConnectionStringUnchanged()
    {
        const string input = "Host=postgres;Database=codeforge;Username=codeforge;Password=secret";
        Assert.Equal(input, Infrastructure.DependencyInjection.NormalizeConnectionString(input));
    }

    [Fact]
    public void NormalizeConnectionString_ConvertsNeonPostgresUriWithSpecialChars()
    {
        const string neonUri =
            "postgresql://neondb_owner:p%40ss%3A123@ep-cool-rain.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

        var normalized = Infrastructure.DependencyInjection.NormalizeConnectionString(neonUri);
        var builder = new NpgsqlConnectionStringBuilder(normalized);

        Assert.Equal("ep-cool-rain.us-east-2.aws.neon.tech", builder.Host);
        Assert.Equal(5432, builder.Port);
        Assert.Equal("neondb", builder.Database);
        Assert.Equal("neondb_owner", builder.Username);
        Assert.Equal("p@ss:123", builder.Password);
        Assert.Equal(SslMode.Require, builder.SslMode);
        Assert.Equal(ChannelBinding.Require, builder.ChannelBinding);
    }

    [Fact]
    public void AddInfrastructure_RegistersExpectedJudgeClientByProvider()
    {
        var defaultConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = "Host=localhost;Database=codeforge;Username=postgres",
            })
            .Build();

        using var defaultProvider = new ServiceCollection()
            .AddLogging()
            .AddSingleton<IConfiguration>(defaultConfig)
            .AddInfrastructure(defaultConfig)
            .BuildServiceProvider();

        Assert.IsType<DockerJudgeClient>(defaultProvider.GetRequiredService<IJudgeClient>());

        var localConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = "Host=localhost;Database=codeforge;Username=postgres",
                ["Judge:Provider"] = "LocalProcess",
            })
            .Build();

        using var localProvider = new ServiceCollection()
            .AddLogging()
            .AddSingleton<IConfiguration>(localConfig)
            .AddInfrastructure(localConfig)
            .BuildServiceProvider();

        Assert.IsType<LocalProcessJudgeClient>(localProvider.GetRequiredService<IJudgeClient>());
    }
}
