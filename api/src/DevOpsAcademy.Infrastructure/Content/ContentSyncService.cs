using System.Text.Json;
using DevOpsAcademy.Domain.Entities;
using DevOpsAcademy.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace DevOpsAcademy.Infrastructure.Content;

public class ContentOptions
{
    public const string Section = "Content";

    /// <summary>`npm run content:build` se bana manifest.json. Docker image mein /app/content/manifest.json.</summary>
    public string ManifestPath { get; set; } = "content/manifest.json";
}

/// <summary>
/// API start hote waqt manifest.json padh ke Modules / Chapters / Lessons tables ko update karta hai
/// (slug / lesson key se upsert). Content repo se hata hua lesson delete nahi hota, IsPublished = false hota hai,
/// taaki purani progress history na toote.
/// </summary>
public class ContentSyncService(AppDbContext db, ILogger<ContentSyncService> log)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public record ManifestLesson(string Slug, string Title, int Order, int EstimatedMinutes, int? ProjectStep, string ContentPath);
    public record ManifestChapter(string Slug, string Title, string Difficulty, int Order, List<ManifestLesson> Lessons);
    public record ManifestModule(string Slug, string Title, int Level, int Order, string Summary, List<string> Prerequisites, List<ManifestChapter> Chapters);
    public record Manifest(int SchemaVersion, List<ManifestModule> Modules);

    public record SyncResult(int Modules, int Chapters, int Lessons, int Unpublished);

    public async Task<SyncResult?> SyncFromFileAsync(string path, CancellationToken ct)
    {
        if (!File.Exists(path))
        {
            log.LogWarning("Content manifest {Path} nahi mila — course tables sync nahi hue", path);
            return null;
        }
        await using var stream = File.OpenRead(path);
        var manifest = await JsonSerializer.DeserializeAsync<Manifest>(stream, Json, ct)
            ?? throw new InvalidDataException("manifest.json khaali hai");
        return await SyncAsync(manifest, ct);
    }

    public async Task<SyncResult> SyncAsync(Manifest manifest, CancellationToken ct)
    {
        if (manifest.SchemaVersion != 1)
            throw new InvalidDataException($"Unsupported manifest schemaVersion {manifest.SchemaVersion}");

        var modules = await db.Modules.Include(m => m.Chapters).ThenInclude(c => c.Lessons)
            .Include(m => m.Prerequisites).ToListAsync(ct);
        var seenLessonKeys = new HashSet<string>();
        int chapterCount = 0, lessonCount = 0;

        foreach (var mm in manifest.Modules)
        {
            var module = modules.SingleOrDefault(m => m.Slug == mm.Slug);
            if (module is null)
            {
                module = new Module { Slug = mm.Slug };
                db.Modules.Add(module);
                modules.Add(module);
            }
            module.Title = mm.Title;
            module.LevelNo = mm.Level;
            module.SortOrder = mm.Order;
            module.Summary = mm.Summary;

            foreach (var mc in mm.Chapters)
            {
                chapterCount++;
                var chapter = module.Chapters.SingleOrDefault(c => c.Slug == mc.Slug);
                if (chapter is null)
                {
                    chapter = new Chapter { Slug = mc.Slug };
                    module.Chapters.Add(chapter);
                }
                chapter.Title = mc.Title;
                chapter.SortOrder = mc.Order;
                chapter.Difficulty = Enum.Parse<Difficulty>(mc.Difficulty, ignoreCase: true);

                foreach (var ml in mc.Lessons)
                {
                    lessonCount++;
                    var key = $"{mm.Slug}/{mc.Slug}/{ml.Slug}";
                    seenLessonKeys.Add(key);
                    var lesson = chapter.Lessons.SingleOrDefault(l => l.Slug == ml.Slug);
                    if (lesson is null)
                    {
                        lesson = new Lesson { Slug = ml.Slug };
                        chapter.Lessons.Add(lesson);
                    }
                    lesson.LessonKey = key;
                    lesson.Title = ml.Title;
                    lesson.SortOrder = ml.Order;
                    lesson.EstimatedMinutes = ml.EstimatedMinutes;
                    lesson.ProjectStepNo = ml.ProjectStep;
                    lesson.ContentPath = ml.ContentPath;
                    lesson.IsPublished = true;
                }
            }
        }
        await db.SaveChangesAsync(ct);

        // Prerequisites (module ids ab mil gaye)
        var bySlug = modules.ToDictionary(m => m.Slug);
        foreach (var mm in manifest.Modules)
        {
            var module = bySlug[mm.Slug];
            var wanted = mm.Prerequisites.Where(bySlug.ContainsKey).Select(s => bySlug[s].Id).ToHashSet();
            module.Prerequisites.RemoveAll(p => !wanted.Contains(p.PrerequisiteModuleId));
            foreach (var id in wanted.Where(id => module.Prerequisites.All(p => p.PrerequisiteModuleId != id)))
                module.Prerequisites.Add(new ModulePrerequisite { ModuleId = module.Id, PrerequisiteModuleId = id });
        }

        var unpublished = 0;
        foreach (var lesson in modules.SelectMany(m => m.Chapters).SelectMany(c => c.Lessons))
        {
            if (lesson.IsPublished && !seenLessonKeys.Contains(lesson.LessonKey))
            {
                lesson.IsPublished = false;
                unpublished++;
            }
        }
        await db.SaveChangesAsync(ct);

        log.LogInformation("Content sync: {Modules} modules, {Chapters} chapters, {Lessons} lessons, {Unpublished} unpublished",
            manifest.Modules.Count, chapterCount, lessonCount, unpublished);
        return new SyncResult(manifest.Modules.Count, chapterCount, lessonCount, unpublished);
    }
}
