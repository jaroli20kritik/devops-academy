namespace DevOpsAcademy.Domain.Entities;

public enum LessonStatus
{
    NotStarted = 0,
    InProgress = 1,
    Completed = 2,
}

public class LessonProgress
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public int LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;
    public LessonStatus Status { get; set; }
    public DateTime LastViewedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
}

public class QuizAttempt
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public int ChapterId { get; set; }
    public Difficulty? Difficulty { get; set; }
    public int Score { get; set; }
    public int TotalQuestions { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime SubmittedAt { get; set; }
    public List<QuizAttemptAnswer> Answers { get; set; } = [];
}

public class QuizAttemptAnswer
{
    public Guid AttemptId { get; set; }
    public QuizAttempt Attempt { get; set; } = null!;
    public int QuestionId { get; set; }
    public int SelectedOptionId { get; set; }
    public bool IsCorrect { get; set; }
}

public class AssignmentProgress
{
    public Guid UserId { get; set; }
    public int AssignmentId { get; set; }
    public string Status { get; set; } = "NotStarted";
    public string ChecklistJson { get; set; } = "[]";
    public string? RepoUrl { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class Bookmark
{
    public Guid UserId { get; set; }
    public int LessonId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class ActivityLog
{
    public long Id { get; set; }
    public Guid UserId { get; set; }
    public int? LessonId { get; set; }
    public string ActivityType { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
