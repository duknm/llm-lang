// LỊCH SỬ THAY ĐỔI
// 2026-12-28: body quá lớn trả 413 thay vì 500
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ JudgeUnavailableException (gỡ hệ thống chấm code)

using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.ErrorHandling;

/// <summary>Turns service exceptions into ProblemDetails. Controllers never catch exceptions themselves.</summary>
public class GlobalExceptionHandler(
    IProblemDetailsService problemDetails,
    IHostEnvironment environment,
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken ct)
    {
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

        httpContext.Response.StatusCode = status;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = new ProblemDetails { Status = status, Title = title, Detail = detail },
        });
    }
}
