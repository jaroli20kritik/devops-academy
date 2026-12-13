using DevOpsAcademy.Domain.Entities;

namespace DevOpsAcademy.Application.Progress;

public record LessonProgressDto(string LessonKey, string Status, DateTime LastViewedAt, DateTime? CompletedAt);

public record ProgressListResponse(IReadOnlyList<LessonProgressDto> Lessons);

public record UpdateProgressRequest(string Status);

public record ImportGuestRequest(IReadOnlyList<LessonProgressDto> Lessons);

public record ProgressSummaryDto(int TotalLessons, int Completed, int Pending, int Percent, int CurrentLevel);

/// <summary>
/// Do jagah ki progress (server + browser guest mode) ko milane ke rules.
/// Pure function hai — DB ke bina unit test hota hai.
/// </summary>
public static class ProgressMerge
{
    public record State(LessonStatus Status, DateTime LastViewedAt, DateTime? CompletedAt);

    public static bool TryParseStatus(string? value, out LessonStatus status) =>
        Enum.TryParse(value, ignoreCase: false, out status) && Enum.IsDefined(status);

    /// <summary>
    /// Completed kabhi wapas InProgress nahi banta merge mein (data loss se bachne ke liye).
    /// LastViewedAt = dono mein se latest. CompletedAt = sabse pehli completion.
    /// Future date (client ki galat ghadi) ko "now" pe clamp karte hain.
    /// </summary>
    public static State Merge(State? existing, State incoming, DateTime now)
    {
        var inc = incoming with
        {
            LastViewedAt = Min(incoming.LastViewedAt, now),
            CompletedAt = incoming.CompletedAt is { } c ? Min(c, now) : null,
        };
        if (existing is null)
        {
            return inc.Status == LessonStatus.Completed
                ? inc with { CompletedAt = inc.CompletedAt ?? inc.LastViewedAt }
                : inc with { CompletedAt = null };
        }

        var status = (LessonStatus)Math.Max((int)existing.Status, (int)inc.Status);
        var lastViewed = Max(existing.LastViewedAt, inc.LastViewedAt);
        DateTime? completedAt = status == LessonStatus.Completed
            ? EarliestNonNull(existing.Status == LessonStatus.Completed ? existing.CompletedAt : null,
                              inc.Status == LessonStatus.Completed ? inc.CompletedAt ?? inc.LastViewedAt : null)
            : null;
        return new State(status, lastViewed, completedAt);
    }

    private static DateTime Min(DateTime a, DateTime b) => a <= b ? a : b;
    private static DateTime Max(DateTime a, DateTime b) => a >= b ? a : b;

    private static DateTime? EarliestNonNull(DateTime? a, DateTime? b) =>
        (a, b) switch
        {
            (null, null) => null,
            (null, _) => b,
            (_, null) => a,
            _ => a <= b ? a : b,
        };
}
