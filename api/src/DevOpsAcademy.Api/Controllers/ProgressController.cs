using DevOpsAcademy.Api.Infrastructure;
using DevOpsAcademy.Application.Progress;
using DevOpsAcademy.Infrastructure.Progress;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DevOpsAcademy.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/progress")]
public class ProgressController(ProgressService progress) : ControllerBase
{
    [HttpGet]
    public Task<ProgressListResponse> List(CancellationToken ct) => progress.ListAsync(User.UserId(), ct);

    [HttpGet("summary")]
    public Task<ProgressSummaryDto> Summary(CancellationToken ct) => progress.SummaryAsync(User.UserId(), ct);

    /// <summary>PUT /api/v1/progress/lessons/docker/docker-basics/what-is-docker</summary>
    [HttpPut("lessons/{module}/{chapter}/{lesson}")]
    public async Task<IActionResult> Update(string module, string chapter, string lesson, UpdateProgressRequest request, CancellationToken ct)
    {
        if (!ProgressMerge.TryParseStatus(request.Status, out var status))
            return ValidationProblem(new ValidationProblemDetails(new Dictionary<string, string[]>
            {
                ["status"] = ["Status NotStarted, InProgress ya Completed hona chahiye."],
            }));

        var found = await progress.UpdateAsync(User.UserId(), $"{module}/{chapter}/{lesson}", status, ct);
        return found ? NoContent() : Problem(statusCode: StatusCodes.Status404NotFound, title: "Lesson nahi mila.");
    }

    [HttpPost("import-guest")]
    public async Task<ActionResult<ProgressListResponse>> ImportGuest(ImportGuestRequest request, CancellationToken ct)
    {
        if (request.Lessons.Count > ProgressService.MaxImportItems)
            return Problem(statusCode: StatusCodes.Status413PayloadTooLarge, title: $"Ek baar mein {ProgressService.MaxImportItems} se zyada lessons import nahi ho sakte.");
        return await progress.ImportGuestAsync(User.UserId(), request.Lessons, ct);
    }
}
