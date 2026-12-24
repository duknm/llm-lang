// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thêm GET / POST review-cards: đưa từ của bài vào Ôn tập
// 2026-12-23: thêm GET quiz và POST quiz/attempts
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Lessons;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Reviews;
using Llm.Application.Reviews.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/lessons")]
public class LessonsController(LessonService lessons, QuizService quizzes, ReviewService reviews) : ControllerBase
{
    [HttpGet("{id:guid}")]
    public Task<LessonDetailResponse> Get(Guid id, CancellationToken ct) =>
        lessons.GetAsync(id, ct);

    [HttpPost("{id:guid}/complete")]
    public Task<CompleteLessonResponse> Complete(Guid id, CancellationToken ct) =>
        lessons.CompleteAsync(id, ct);

    [HttpGet("{id:guid}/quiz")]
    public Task<QuizResponse> GetQuiz(Guid id, CancellationToken ct) =>
        quizzes.GetAsync(id, ct);

    [HttpPost("{id:guid}/quiz/attempts")]
    public Task<QuizAttemptResponse> SubmitQuiz(Guid id, SubmitQuizRequest request, CancellationToken ct) =>
        quizzes.SubmitAsync(id, request, ct);

    [HttpGet("{id:guid}/review-cards")]
    public Task<LessonReviewResponse> GetReviewCards(Guid id, [FromQuery] NewCardsRequest request, CancellationToken ct) =>
        reviews.GetLessonAsync(id, request, ct);

    [HttpPost("{id:guid}/review-cards")]
    public Task<LessonReviewResponse> AddReviewCards(Guid id, NewCardsRequest request, CancellationToken ct) =>
        reviews.StartLessonAsync(id, request, ct);
}
