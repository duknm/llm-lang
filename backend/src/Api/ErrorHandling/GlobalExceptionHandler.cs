// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lỗi 409 trả thêm code
// 2026-12-29: lưu bị hỏng vì tài khoản đang gọi vừa bị xóa thì trả 401 thay vì 500
// 2026-12-28: body quá lớn trả 413 thay vì 500
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ JudgeUnavailableException (gỡ hệ thống chấm code)

using System.Data.Common;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Llm.Api.ErrorHandling;

/// <summary>Turns service exceptions into ProblemDetails. Controllers never catch exceptions themselves.</summary>
public class GlobalExceptionHandler(
    IProblemDetailsService problemDetails,
    IHostEnvironment environment,
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken ct)
    {
        if (await IsCallerDeletedAsync(httpContext, exception, ct))
            exception = new UnauthorizedException(ErrorMessages.NotLoggedIn);

        var (status, title) = exception switch
        {
            NotFoundException => (StatusCodes.Status404NotFound, "Không tìm thấy"),
            BadRequestException => (StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ"),
            UnauthorizedException => (StatusCodes.Status401Unauthorized, "Chưa xác thực"),
            ForbiddenException => (StatusCodes.Status403Forbidden, "Không đủ quyền"),
            ConflictException => (StatusCodes.Status409Conflict, "Dữ liệu bị trùng"),
            // Thrown by the server while it reads the body.
            BadHttpRequestException { StatusCode: StatusCodes.Status413PayloadTooLarge } =>
                (StatusCodes.Status413PayloadTooLarge, "Dữ liệu quá lớn"),
            _ => (StatusCodes.Status500InternalServerError, "Lỗi hệ thống"),
        };

        string detail;
        if (status == StatusCodes.Status500InternalServerError)
        {
            logger.LogError(exception, "Unhandled exception for {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
            detail = environment.IsDevelopment() ? exception.Message : "Đã có lỗi xảy ra, vui lòng thử lại sau.";
        }
        else
        {
            detail = status == StatusCodes.Status413PayloadTooLarge ? ErrorMessages.RequestTooLarge : exception.Message;
        }

        var problem = new ProblemDetails { Status = status, Title = title, Detail = detail };
        if (exception is ConflictException { Code: { } code })
            problem.Extensions["code"] = code;

        httpContext.Response.StatusCode = status;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = problem,
        });
    }

    /// <summary>
    /// An Admin can delete an account while one of its requests is running. What that request saves then has no user any
    /// more, or finds its rows gone. Any request that saves something can end this way, so it is handled here.
    /// </summary>
    private static async Task<bool> IsCallerDeletedAsync(HttpContext httpContext, Exception exception, CancellationToken ct)
    {
        if (exception is not DbUpdateException ||
            !(exception is DbUpdateConcurrencyException || exception.GetBaseException() is DbException { SqlState: "23503" }))
            return false;

        // Not the context of the request, which still holds what could not be saved.
        await using var scope = httpContext.RequestServices.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
        return scope.ServiceProvider.GetRequiredService<ICurrentUser>().Id is { } id && !await db.Users.AnyAsync(u => u.Id == id, ct);
    }
}
