// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm nội dung tiếng Việt cho 429
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Common;

namespace Llm.Api.ErrorHandling;

public static class ProblemDetailsSetup
{
    /// <summary>
    /// Bodies for errors that do not come from a service (401/403 from JwtBearer, unknown routes, 429 from the rate limiter),
    /// so the frontend always gets a Vietnamese `detail`.
    /// </summary>
    public static IServiceCollection AddApiProblemDetails(this IServiceCollection services) =>
        services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
        {
            var problem = context.ProblemDetails;
            if (problem.Detail is not null)
                return;

            (problem.Title, problem.Detail) = problem.Status switch
            {
                StatusCodes.Status401Unauthorized => ("Chưa đăng nhập", ErrorMessages.NotLoggedIn),
                StatusCodes.Status403Forbidden => ("Không đủ quyền", ErrorMessages.NoPermission),
                StatusCodes.Status404NotFound => ("Không tìm thấy", "Đường dẫn API không tồn tại."),
                StatusCodes.Status429TooManyRequests => ("Quá nhiều yêu cầu", ErrorMessages.TooManyRequests),
                _ => (problem.Title, problem.Detail),
            };
        });
}
