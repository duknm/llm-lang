// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm API ghép đề
// 2026-12-29: thêm API kết quả theo từng bài quiz của lớp
// 2026-12-28: thêm API nhập chương từ file
// 2026-12-25: thêm API xem và đổi mã mời, xóa người học khỏi khóa
// 2026-12-23: thêm API tiến độ lớp: từ hay sai, chi tiết người học, chi tiết lần làm
// 2026-12-23: thêm GET / PUT danh sách từ của bài học
// 2026-12-23: thêm GET / PUT / DELETE quiz của bài học
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Common;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Author + "," + Roles.Admin)]
[Route("api/manage")]
public class ManageCoursesController(
    CourseManageService courses, CourseProgressService progress, LessonWordManageService words, QuizManageService quizzes,
    QuizMixService mix)
    : ControllerBase
{
    [HttpGet("courses")]
    public Task<IReadOnlyList<CourseListItem>> List(CancellationToken ct) =>
        courses.ListAsync(ct);

    [HttpGet("courses/{id:guid}")]
    public Task<CourseDetailResponse> Get(Guid id, CancellationToken ct) =>
        courses.GetAsync(id, ct);

    [HttpGet("courses/{id:guid}/learners")]
    public Task<CourseLearnersResponse> Learners(Guid id, CancellationToken ct) =>
        progress.GetLearnersAsync(id, ct);

    [HttpDelete("courses/{id:guid}/learners/{userId:guid}")]
    public async Task<IActionResult> RemoveLearner(Guid id, Guid userId, CancellationToken ct)
    {
        await courses.RemoveLearnerAsync(id, userId, ct);
        return NoContent();
    }

    [HttpGet("courses/{id:guid}/invite-code")]
    public Task<InviteCodeResponse> GetInviteCode(Guid id, CancellationToken ct) =>
        courses.GetInviteCodeAsync(id, ct);

    /// <summary>Replaces the code.</summary>
    [HttpPost("courses/{id:guid}/invite-code")]
    public Task<InviteCodeResponse> ChangeInviteCode(Guid id, CancellationToken ct) =>
        courses.ChangeInviteCodeAsync(id, ct);

    [HttpGet("courses/{id:guid}/weak-words")]
    public Task<CourseWeakWordsResponse> WeakWords(Guid id, CancellationToken ct) =>
        progress.GetWeakWordsAsync(id, ct);

    [HttpGet("courses/{id:guid}/quizzes")]
    public Task<CourseQuizzesResponse> Quizzes(Guid id, CancellationToken ct) =>
        progress.GetQuizzesAsync(id, ct);

    /// <summary>Takes questions for a quiz that is being written; saves nothing. The limit is above the longest list to avoid.</summary>
    [HttpPost("courses/{id:guid}/quiz-mix")]
    [RequestSizeLimit(8 * 1024 * 1024)]
    public Task<QuizMixResponse> MixQuiz(Guid id, QuizMixRequest request, CancellationToken ct) =>
        mix.MixAsync(id, request, ct);

    [HttpGet("courses/{id:guid}/quizzes/{lessonId:guid}")]
    public Task<CourseQuizResponse> Quiz(Guid id, Guid lessonId, CancellationToken ct) =>
        progress.GetQuizAsync(id, lessonId, ct);

    [HttpGet("courses/{id:guid}/learners/{userId:guid}")]
    public Task<LearnerProgressResponse> Learner(Guid id, Guid userId, CancellationToken ct) =>
        progress.GetLearnerAsync(id, userId, ct);

    [HttpGet("courses/{id:guid}/learners/{userId:guid}/attempts/{attemptId:guid}")]
    public Task<LearnerAttemptResponse> Attempt(Guid id, Guid userId, Guid attemptId, CancellationToken ct) =>
        progress.GetAttemptAsync(id, userId, attemptId, ct);

    [HttpPost("courses")]
    public async Task<ActionResult<CourseListItem>> Create(UpsertCourseRequest request, CancellationToken ct)
    {
        var course = await courses.SaveCourseAsync(null, request, ct);
        return CreatedAtAction(nameof(Get), new { id = course.Id }, course);
    }

    [HttpPut("courses/{id:guid}")]
    public Task<CourseListItem> Update(Guid id, UpsertCourseRequest request, CancellationToken ct) =>
        courses.SaveCourseAsync(id, request, ct);

    [HttpPost("courses/{id:guid}/publish")]
    public Task<CourseListItem> TogglePublish(Guid id, CancellationToken ct) =>
        courses.TogglePublishAsync(id, ct);

    [HttpDelete("courses/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await courses.DeleteCourseAsync(id, ct);
        return NoContent();
    }

    /// <summary>Adds the chapters of a file. The limit is the size of the file: the page sends it without extra spaces.</summary>
    [HttpPost("courses/{id:guid}/chapters/import")]
    [RequestSizeLimit(5 * 1024 * 1024)]
    public async Task<IActionResult> ImportChapters(Guid id, ImportChaptersRequest request, CancellationToken ct)
    {
        var created = await courses.ImportChaptersAsync(id, request, ct);
        return Created($"/api/manage/courses/{id}", created);
    }

    [HttpPost("chapters")]
    public async Task<IActionResult> CreateChapter(UpsertChapterRequest request, CancellationToken ct)
    {
        var id = await courses.SaveChapterAsync(null, request, ct);
        return Created($"/api/manage/chapters/{id}", new { id });
    }

    [HttpPut("chapters/{id:guid}")]
    public async Task<IActionResult> UpdateChapter(Guid id, UpsertChapterRequest request, CancellationToken ct)
    {
        await courses.SaveChapterAsync(id, request, ct);
        return NoContent();
    }

    [HttpDelete("chapters/{id:guid}")]
    public async Task<IActionResult> DeleteChapter(Guid id, CancellationToken ct)
    {
        await courses.DeleteChapterAsync(id, ct);
        return NoContent();
    }

    [HttpPost("lessons")]
    public async Task<IActionResult> CreateLesson(UpsertLessonRequest request, CancellationToken ct)
    {
        var id = await courses.SaveLessonAsync(null, request, ct);
        return Created($"/api/lessons/{id}", new { id });
    }

    [HttpPut("lessons/{id:guid}")]
    public async Task<IActionResult> UpdateLesson(Guid id, UpsertLessonRequest request, CancellationToken ct)
    {
        await courses.SaveLessonAsync(id, request, ct);
        return NoContent();
    }

    [HttpDelete("lessons/{id:guid}")]
    public async Task<IActionResult> DeleteLesson(Guid id, CancellationToken ct)
    {
        await courses.DeleteLessonAsync(id, ct);
        return NoContent();
    }

    [HttpGet("lessons/{id:guid}/words")]
    public Task<ManageLessonWordsResponse> GetWords(Guid id, CancellationToken ct) =>
        words.GetAsync(id, ct);

    [HttpPut("lessons/{id:guid}/words")]
    public Task<ManageLessonWordsResponse> SaveWords(Guid id, UpsertLessonWordsRequest request, CancellationToken ct) =>
        words.SaveAsync(id, request, ct);

    [HttpGet("lessons/{id:guid}/quiz")]
    public Task<ManageQuizResponse> GetQuiz(Guid id, CancellationToken ct) =>
        quizzes.GetAsync(id, ct);

    [HttpPut("lessons/{id:guid}/quiz")]
    public Task<ManageQuizResponse> SaveQuiz(Guid id, UpsertQuizRequest request, CancellationToken ct) =>
        quizzes.SaveAsync(id, request, ct);

    [HttpDelete("lessons/{id:guid}/quiz")]
    public async Task<IActionResult> DeleteQuiz(Guid id, CancellationToken ct)
    {
        await quizzes.DeleteAsync(id, ct);
        return NoContent();
    }
}
