using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace DevOpsAcademy.Infrastructure.Persistence;

public static class DatabaseInitializer
{
    /// <summary>
    /// Migrations hain to apply karo; abhi tak koi migration nahi bani (Phase 2 start) to schema EnsureCreated se banao.
    /// Pehli migration: `dotnet ef migrations add InitialCreate -p src/DevOpsAcademy.Infrastructure -s src/DevOpsAcademy.Api`.
    /// </summary>
    public static async Task InitializeAsync(AppDbContext db, ILogger log, CancellationToken ct = default)
    {
        if (db.Database.IsRelational() && db.Database.GetMigrations().Any())
        {
            log.LogInformation("Database migrations apply ho rahi hain");
            await db.Database.MigrateAsync(ct);
        }
        else
        {
            log.LogWarning("Koi EF migration nahi mili — EnsureCreated se schema bana rahe hain (sirf development ke liye theek)");
            await db.Database.EnsureCreatedAsync(ct);
        }
    }
}
