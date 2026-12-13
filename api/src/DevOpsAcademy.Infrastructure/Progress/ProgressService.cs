using DevOpsAcademy.Application.Progress;
using DevOpsAcademy.Domain.Entities;
using DevOpsAcademy.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DevOpsAcademy.Infrastructure.Progress;

public class ProgressService(AppDbContext db, TimeProvider time)
{
    private DateTime Now => time.GetUtcNow().UtcDateTime;

    /// <summary>Guest import mein ek request mein itne se zyada items nahi (abuse se bachne ke liye).</summary>
    public const int MaxImportItems = 2000;

    public async Task<ProgressListResponse> ListAsync(Guid userId, CancellationToken ct)
    {
        var rows = await db.LessonProgress
            .Where(p => p.UserId == userId && p.Lesson.IsPublished)
            .Select(p => new { p.Lesson.LessonKey, p.Status, p.LastViewedAt, p.CompletedAt })
            .ToListAsync(ct);
        return new ProgressListResponse(rows
            .OrderByDescending(r => r.LastViewedAt)
            .Select(r => new LessonProgressDto(r.LessonKey, r.Status.ToString(), AsUtc(r.LastViewedAt), AsUtcOrNull(r.CompletedAt)))
            .ToList());
    }

    /// <summary>false = lesson key exist nahi karti.</summary>
    public async Task<bool> UpdateAsync(Guid userId, string lessonKey, LessonStatus status, CancellationToken ct)
    {
        var lesson = await db.Lessons.SingleOrDefaultAsync(l => l.LessonKey == lessonKey && l.IsPublished, ct);
        if (lesson is null) return false;

        var row = await db.LessonProgress.FindAsync(new object[] { userId, lesson.Id }, ct);
        if (row is null)
        {
            row = new LessonProgress { UserId = userId, LessonId = lesson.Id };
            db.LessonProgress.Add(row);
        }

        // Direct update user ka explicit action hai ("undo complete" allowed), isliye yahan merge nahi.
        row.Status = status;
        row.LastViewedAt = Now;
        row.CompletedAt = status == LessonStatus.Completed ? row.CompletedAt ?? Now : null;

        db.ActivityLog.Add(new ActivityLog
        {
            UserId = userId,
            LessonId = lesson.Id,
            ActivityType = status == LessonStatus.Completed ? "LessonCompleted" : "LessonViewed",
            CreatedAt = Now,
        });
        await db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<ProgressListResponse> ImportGuestAsync(Guid userId, IReadOnlyList<LessonProgressDto> items, CancellationToken ct)
    {
        var incoming = items
            .Take(MaxImportItems)
            .Where(i => ProgressMerge.TryParseStatus(i.Status, out _))
            .GroupBy(i => i.LessonKey)
            .ToDictionary(g => g.Key, g => g.ToList());

        if (incoming.Count > 0)
        {
            var keys = incoming.Keys.ToList();
            var lessons = await db.Lessons.Where(l => keys.Contains(l.LessonKey) && l.IsPublished)
                .Select(l => new { l.Id, l.LessonKey }).ToListAsync(ct);
            var lessonIds = lessons.Select(l => l.Id).ToList();
            var existing = await db.LessonProgress.Where(p => p.UserId == userId && lessonIds.Contains(p.LessonId))
                .ToDictionaryAsync(p => p.LessonId, ct);

            foreach (var lesson in lessons)
            {
                existing.TryGetValue(lesson.Id, out var row);
                ProgressMerge.State? state = row is null ? null : new(row.Status, AsUtc(row.LastViewedAt), AsUtcOrNull(row.CompletedAt));
                foreach (var item in incoming[lesson.LessonKey])
                {
                    ProgressMerge.TryParseStatus(item.Status, out var status);
                    state = ProgressMerge.Merge(state, new(status, item.LastViewedAt.ToUniversalTime(), item.CompletedAt?.ToUniversalTime()), Now);
                }
                if (state is null) continue;
                if (row is null)
                {
                    row = new LessonProgress { UserId = userId, LessonId = lesson.Id };
                    db.LessonProgress.Add(row);
                }
                row.Status = state.Status;
                row.LastViewedAt = state.LastViewedAt;
                row.CompletedAt = state.CompletedAt;
            }
            await db.SaveChangesAsync(ct);
        }
        return await ListAsync(userId, ct);
    }

    public async Task<ProgressSummaryDto> SummaryAsync(Guid userId, CancellationToken ct)
    {
        var lessons = await db.Lessons.Where(l => l.IsPublished)
            .Select(l => new { l.Id, Level = l.Chapter.Module.LevelNo }).ToListAsync(ct);
        var done = (await db.LessonProgress
                .Where(p => p.UserId == userId && p.Status == LessonStatus.Completed)
                .Select(p => p.LessonId).ToListAsync(ct))
            .ToHashSet();

        var completed = lessons.Count(l => done.Contains(l.Id));
        var pendingLevels = lessons.Where(l => !done.Contains(l.Id)).Select(l => l.Level).ToList();
        var level = pendingLevels.Count > 0 ? pendingLevels.Min() : lessons.Count > 0 ? lessons.Max(l => l.Level) : 1;
        var percent = lessons.Count == 0 ? 0 : (int)Math.Round(completed * 100.0 / lessons.Count);
        return new ProgressSummaryDto(lessons.Count, completed, lessons.Count - completed, percent, level);
    }

    // SQL Server / SQLite DateTime ko Kind=Unspecified ke saath lautate hain; hum hamesha UTC save karte hain.
    private static DateTime AsUtc(DateTime d) => DateTime.SpecifyKind(d, DateTimeKind.Utc);
    private static DateTime? AsUtcOrNull(DateTime? d) => d is { } v ? AsUtc(v) : null;
}
