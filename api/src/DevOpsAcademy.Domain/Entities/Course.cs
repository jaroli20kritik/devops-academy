namespace DevOpsAcademy.Domain.Entities;

public enum Difficulty
{
    Beginner = 1,
    Intermediate = 2,
    Advanced = 3,
}

public class Module
{
    public int Id { get; set; }
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public int LevelNo { get; set; }
    public int SortOrder { get; set; }
    public string Summary { get; set; } = "";

    public List<Chapter> Chapters { get; set; } = [];
    public List<ModulePrerequisite> Prerequisites { get; set; } = [];
}

public class ModulePrerequisite
{
    public int ModuleId { get; set; }
    public Module Module { get; set; } = null!;
    public int PrerequisiteModuleId { get; set; }
    public Module PrerequisiteModule { get; set; } = null!;
}

public class Chapter
{
    public int Id { get; set; }
    public int ModuleId { get; set; }
    public Module Module { get; set; } = null!;
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public Difficulty Difficulty { get; set; }
    public int SortOrder { get; set; }

    public List<Lesson> Lessons { get; set; } = [];
    public List<QuizQuestion> QuizQuestions { get; set; } = [];
}

public class Lesson
{
    public int Id { get; set; }
    public int ChapterId { get; set; }
    public Chapter Chapter { get; set; } = null!;

    /// <summary>"module/chapter/lesson" — frontend isi key se progress bhejta hai. Unique.</summary>
    public string LessonKey { get; set; } = "";
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string ContentPath { get; set; } = "";
    public int EstimatedMinutes { get; set; }
    public int SortOrder { get; set; }
    public int? ProjectStepNo { get; set; }

    /// <summary>false = content repo se hata diya gaya; progress history bachane ke liye row delete nahi hoti.</summary>
    public bool IsPublished { get; set; } = true;
}

public class QuizQuestion
{
    public int Id { get; set; }
    public int ChapterId { get; set; }
    public Chapter Chapter { get; set; } = null!;
    public string ExternalKey { get; set; } = "";
    public Difficulty Difficulty { get; set; }
    public string QuestionText { get; set; } = "";
    public string Explanation { get; set; } = "";
    public List<QuizOption> Options { get; set; } = [];
}

public class QuizOption
{
    public int Id { get; set; }
    public int QuestionId { get; set; }
    public QuizQuestion Question { get; set; } = null!;
    public string OptionText { get; set; } = "";
    public bool IsCorrect { get; set; }
    public int SortOrder { get; set; }
}

public class Assignment
{
    public int Id { get; set; }
    public int ModuleId { get; set; }
    public Module Module { get; set; } = null!;
    public int? ChapterId { get; set; }
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public Difficulty Difficulty { get; set; }
    public string ContentPath { get; set; } = "";
}
