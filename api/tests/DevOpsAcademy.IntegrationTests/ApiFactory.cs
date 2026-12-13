using DevOpsAcademy.Infrastructure.Content;
using DevOpsAcademy.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using static DevOpsAcademy.Infrastructure.Content.ContentSyncService;

namespace DevOpsAcademy.IntegrationTests;

/// <summary>Har test class ke liye alag SQLite file DB, SQL Server ki zaroorat nahi.</summary>
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _dbPath = Path.Combine(Path.GetTempPath(), $"dla-test-{Guid.NewGuid():N}.db");

    public static readonly Manifest SampleManifest = new(1,
    [
        new ManifestModule("git-github", "Git aur GitHub", 1, 2, "Version control", [],
        [
            new ManifestChapter("git-basics", "Git Basics", "beginner", 1,
            [
                new ManifestLesson("what-is-git", "Git kya hai?", 1, 30, null, "modules/git-github/beginner/01-git-basics/01-what-is-git.md"),
            ]),
        ]),
        new ManifestModule("docker", "Docker", 2, 1, "Containers", ["git-github"],
        [
            new ManifestChapter("docker-basics", "Docker Basics", "beginner", 1,
            [
                new ManifestLesson("what-is-docker", "Docker kya hai?", 1, 40, null, "modules/docker/beginner/01-docker-basics/01-what-is-docker.md"),
                new ManifestLesson("first-container", "Pehla container", 2, 30, 6, "modules/docker/beginner/01-docker-basics/02-first-container.md"),
            ]),
        ]),
    ]);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Database:Provider", "Sqlite");
        builder.UseSetting("ConnectionStrings:Default", $"Data Source={_dbPath}");
        builder.UseSetting("Jwt:SigningKey", "integration-test-signing-key-0123456789abcdef");
        builder.UseSetting("RateLimit:AuthPerMinute", "1000");
    }

    public async Task InitializeAsync()
    {
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.EnsureCreatedAsync();
        await scope.ServiceProvider.GetRequiredService<ContentSyncService>().SyncAsync(SampleManifest, CancellationToken.None);
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        await base.DisposeAsync();
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        if (File.Exists(_dbPath)) File.Delete(_dbPath);
    }
}
