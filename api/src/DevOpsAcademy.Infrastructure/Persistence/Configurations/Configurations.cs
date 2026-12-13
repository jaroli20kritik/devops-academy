using DevOpsAcademy.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DevOpsAcademy.Infrastructure.Persistence.Configurations;

internal class UserConfig : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> e)
    {
        e.Property(x => x.Email).HasMaxLength(254).IsRequired();
        e.HasIndex(x => x.Email).IsUnique();
        e.Property(x => x.DisplayName).HasMaxLength(60).IsRequired();
        e.Property(x => x.PasswordHash).HasMaxLength(200).IsRequired();
        e.Property(x => x.Theme).HasMaxLength(10);
        e.ToTable(t => t.HasCheckConstraint("CK_Users_CurrentLevel", "[CurrentLevel] BETWEEN 1 AND 7"));
    }
}

internal class RefreshTokenConfig : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> e)
    {
        e.Property(x => x.TokenHash).HasMaxLength(64).IsRequired();
        e.HasIndex(x => x.TokenHash).IsUnique();
        e.Property(x => x.ReplacedByTokenHash).HasMaxLength(64);
        e.HasOne(x => x.User).WithMany(u => u.RefreshTokens).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal class ModuleConfig : IEntityTypeConfiguration<Module>
{
    public void Configure(EntityTypeBuilder<Module> e)
    {
        e.Property(x => x.Slug).HasMaxLength(80).IsRequired();
        e.HasIndex(x => x.Slug).IsUnique();
        e.Property(x => x.Title).HasMaxLength(120).IsRequired();
        e.Property(x => x.Summary).HasMaxLength(500);
    }
}

internal class ModulePrerequisiteConfig : IEntityTypeConfiguration<ModulePrerequisite>
{
    public void Configure(EntityTypeBuilder<ModulePrerequisite> e)
    {
        e.HasKey(x => new { x.ModuleId, x.PrerequisiteModuleId });
        e.HasOne(x => x.Module).WithMany(m => m.Prerequisites).HasForeignKey(x => x.ModuleId).OnDelete(DeleteBehavior.Cascade);
        // SQL Server multiple cascade paths allow nahi karta, isliye doosri FK pe NoAction.
        e.HasOne(x => x.PrerequisiteModule).WithMany().HasForeignKey(x => x.PrerequisiteModuleId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal class ChapterConfig : IEntityTypeConfiguration<Chapter>
{
    public void Configure(EntityTypeBuilder<Chapter> e)
    {
        e.Property(x => x.Slug).HasMaxLength(80).IsRequired();
        e.Property(x => x.Title).HasMaxLength(160).IsRequired();
        e.HasIndex(x => new { x.ModuleId, x.Slug }).IsUnique();
        e.HasOne(x => x.Module).WithMany(m => m.Chapters).HasForeignKey(x => x.ModuleId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal class LessonConfig : IEntityTypeConfiguration<Lesson>
{
    public void Configure(EntityTypeBuilder<Lesson> e)
    {
        e.Property(x => x.LessonKey).HasMaxLength(250).IsRequired();
        e.HasIndex(x => x.LessonKey).IsUnique();
        e.Property(x => x.Slug).HasMaxLength(80).IsRequired();
        e.Property(x => x.Title).HasMaxLength(200).IsRequired();
        e.Property(x => x.ContentPath).HasMaxLength(400).IsRequired();
        e.HasOne(x => x.Chapter).WithMany(c => c.Lessons).HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal class QuizQuestionConfig : IEntityTypeConfiguration<QuizQuestion>
{
    public void Configure(EntityTypeBuilder<QuizQuestion> e)
    {
        e.Property(x => x.ExternalKey).HasMaxLength(120).IsRequired();
        e.HasIndex(x => x.ExternalKey).IsUnique();
        e.Property(x => x.QuestionText).HasMaxLength(1000).IsRequired();
        e.Property(x => x.Explanation).HasMaxLength(2000).IsRequired();
        e.HasOne(x => x.Chapter).WithMany(c => c.QuizQuestions).HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal class QuizOptionConfig : IEntityTypeConfiguration<QuizOption>
{
    public void Configure(EntityTypeBuilder<QuizOption> e)
    {
        e.Property(x => x.OptionText).HasMaxLength(500).IsRequired();
        e.HasOne(x => x.Question).WithMany(q => q.Options).HasForeignKey(x => x.QuestionId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal class AssignmentConfig : IEntityTypeConfiguration<Assignment>
{
    public void Configure(EntityTypeBuilder<Assignment> e)
    {
        e.Property(x => x.Slug).HasMaxLength(80).IsRequired();
        e.Property(x => x.Title).HasMaxLength(200).IsRequired();
        e.Property(x => x.ContentPath).HasMaxLength(400).IsRequired();
        e.HasIndex(x => new { x.ModuleId, x.Slug }).IsUnique();
        e.HasOne(x => x.Module).WithMany().HasForeignKey(x => x.ModuleId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal class LessonProgressConfig : IEntityTypeConfiguration<LessonProgress>
{
    public void Configure(EntityTypeBuilder<LessonProgress> e)
    {
        e.HasKey(x => new { x.UserId, x.LessonId });
        e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        e.HasOne(x => x.Lesson).WithMany().HasForeignKey(x => x.LessonId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal class QuizAttemptConfig : IEntityTypeConfiguration<QuizAttempt>
{
    public void Configure(EntityTypeBuilder<QuizAttempt> e)
    {
        e.HasIndex(x => new { x.UserId, x.ChapterId });
        e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        e.HasOne<Chapter>().WithMany().HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal class QuizAttemptAnswerConfig : IEntityTypeConfiguration<QuizAttemptAnswer>
{
    public void Configure(EntityTypeBuilder<QuizAttemptAnswer> e)
    {
        e.HasKey(x => new { x.AttemptId, x.QuestionId });
        e.HasOne(x => x.Attempt).WithMany(a => a.Answers).HasForeignKey(x => x.AttemptId).OnDelete(DeleteBehavior.Cascade);
        e.HasOne<QuizQuestion>().WithMany().HasForeignKey(x => x.QuestionId).OnDelete(DeleteBehavior.NoAction);
        e.HasOne<QuizOption>().WithMany().HasForeignKey(x => x.SelectedOptionId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal class AssignmentProgressConfig : IEntityTypeConfiguration<AssignmentProgress>
{
    public void Configure(EntityTypeBuilder<AssignmentProgress> e)
    {
        e.HasKey(x => new { x.UserId, x.AssignmentId });
        e.Property(x => x.Status).HasMaxLength(20);
        e.Property(x => x.RepoUrl).HasMaxLength(400);
        e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        e.HasOne<Assignment>().WithMany().HasForeignKey(x => x.AssignmentId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal class BookmarkConfig : IEntityTypeConfiguration<Bookmark>
{
    public void Configure(EntityTypeBuilder<Bookmark> e)
    {
        e.HasKey(x => new { x.UserId, x.LessonId });
        e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        e.HasOne<Lesson>().WithMany().HasForeignKey(x => x.LessonId).OnDelete(DeleteBehavior.NoAction);
    }
}

internal class ActivityLogConfig : IEntityTypeConfiguration<ActivityLog>
{
    public void Configure(EntityTypeBuilder<ActivityLog> e)
    {
        e.Property(x => x.ActivityType).HasMaxLength(40).IsRequired();
        e.HasIndex(x => new { x.UserId, x.CreatedAt });
        e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        e.HasOne<Lesson>().WithMany().HasForeignKey(x => x.LessonId).OnDelete(DeleteBehavior.NoAction);
    }
}
