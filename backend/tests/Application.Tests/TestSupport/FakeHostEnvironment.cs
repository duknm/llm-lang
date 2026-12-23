// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace Llm.Application.Tests.TestSupport;

public class FakeHostEnvironment(string environmentName) : IHostEnvironment
{
    public string EnvironmentName { get; set; } = environmentName;
    public string ApplicationName { get; set; } = "Llm.Application.Tests";
    public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}
