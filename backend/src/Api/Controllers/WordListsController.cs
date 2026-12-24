// LỊCH SỬ THAY ĐỔI
// 2026-12-24: đổi tên StartWordListRequest thành NewCardsRequest
// 2026-12-23: tạo file

using Llm.Application.Reviews;
using Llm.Application.Reviews.Dtos;
using Llm.Application.Vocabulary;
using Llm.Application.Vocabulary.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/word-lists")]
public class WordListsController(VocabularyService vocabulary, ReviewService reviews) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<WordListResponse>> GetAll([FromQuery] WordListQuery query, CancellationToken ct) =>
        vocabulary.GetWordListsAsync(query, ct);

    [HttpPost("{id:guid}/start")]
    public Task<StartWordListResponse> Start(Guid id, NewCardsRequest request, CancellationToken ct) =>
        reviews.StartWordListAsync(id, request, ct);
}
