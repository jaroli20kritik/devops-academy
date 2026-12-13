using DevOpsAcademy.Application.Progress;
using DevOpsAcademy.Domain.Entities;
using State = DevOpsAcademy.Application.Progress.ProgressMerge.State;

namespace DevOpsAcademy.UnitTests;

public class ProgressMergeTests
{
    private static readonly DateTime Now = new(2026, 12, 10, 6, 0, 0, DateTimeKind.Utc);
    private static DateTime Day(int d) => new(2026, 12, d, 5, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void New_completed_item_gets_completed_at()
    {
        var r = ProgressMerge.Merge(null, new State(LessonStatus.Completed, Day(5), null), Now);
        Assert.Equal(LessonStatus.Completed, r.Status);
        Assert.Equal(Day(5), r.CompletedAt);
    }

    [Fact]
    public void New_in_progress_item_has_no_completed_at()
    {
        var r = ProgressMerge.Merge(null, new State(LessonStatus.InProgress, Day(5), Day(4)), Now);
        Assert.Null(r.CompletedAt);
    }

    [Fact]
    public void Completed_never_downgrades_during_merge()
    {
        var existing = new State(LessonStatus.Completed, Day(3), Day(3));
        var r = ProgressMerge.Merge(existing, new State(LessonStatus.InProgress, Day(6), null), Now);
        Assert.Equal(LessonStatus.Completed, r.Status);
        Assert.Equal(Day(3), r.CompletedAt);
        Assert.Equal(Day(6), r.LastViewedAt);
    }

    [Fact]
    public void Earliest_completion_wins_when_both_completed()
    {
        var existing = new State(LessonStatus.Completed, Day(8), Day(8));
        var r = ProgressMerge.Merge(existing, new State(LessonStatus.Completed, Day(2), Day(2)), Now);
        Assert.Equal(Day(2), r.CompletedAt);
        Assert.Equal(Day(8), r.LastViewedAt);
    }

    [Fact]
    public void Future_client_dates_are_clamped_to_now()
    {
        var r = ProgressMerge.Merge(null, new State(LessonStatus.Completed, Now.AddYears(1), Now.AddYears(1)), Now);
        Assert.Equal(Now, r.LastViewedAt);
        Assert.Equal(Now, r.CompletedAt);
    }

    [Theory]
    [InlineData("Completed", true)]
    [InlineData("InProgress", true)]
    [InlineData("completed", false)]
    [InlineData("Done", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void Status_parsing_is_strict(string? value, bool ok) =>
        Assert.Equal(ok, ProgressMerge.TryParseStatus(value, out _));
}
