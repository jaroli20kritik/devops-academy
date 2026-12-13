using DevOpsAcademy.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DevOpsAcademy.Api.Controllers;

[ApiController]
[Route("api/v1/modules")]
public class ModulesController(AppDbContext db) : ControllerBase
{
    public record ModuleSummary(string Slug, string Title, int Level, int Order, int Chapters, int Lessons);

    /// <summary>Course structure DB se (frontend static manifest use karta hai; ye monitoring / admin ke liye).</summary>
    [HttpGet]
    public async Task<IReadOnlyList<ModuleSummary>> List(CancellationToken ct) =>
        await db.Modules
            .OrderBy(m => m.LevelNo).ThenBy(m => m.SortOrder)
            .Select(m => new ModuleSummary(m.Slug, m.Title, m.LevelNo, m.SortOrder, m.Chapters.Count,
                m.Chapters.SelectMany(c => c.Lessons).Count(l => l.IsPublished)))
            .ToListAsync(ct);
}
