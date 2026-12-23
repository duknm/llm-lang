// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Application.Vocabulary;
using Llm.Application.Vocabulary.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/languages")]
public class LanguagesController(VocabularyService vocabulary) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<LanguageResponse>> GetAll(CancellationToken ct) =>
        vocabulary.GetLanguagesAsync(ct);
}
