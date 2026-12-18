using CodeForge.Application.Common;

namespace CodeForge.Api.ErrorHandling;

public static class ProblemDetailsSetup
{
    /// <summary>
    /// Bodies for errors that do not come from a service (401/403 from JwtBearer, unknown routes),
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
                _ => (problem.Title, problem.Detail),
            };
        });
}
