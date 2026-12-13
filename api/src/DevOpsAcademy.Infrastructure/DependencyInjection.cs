using DevOpsAcademy.Domain.Entities;
using DevOpsAcademy.Infrastructure.Auth;
using DevOpsAcademy.Infrastructure.Content;
using DevOpsAcademy.Infrastructure.Persistence;
using DevOpsAcademy.Infrastructure.Progress;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace DevOpsAcademy.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        // "SqlServer" (default, Docker / production) ya "Sqlite" (bina SQL Server ke quick local run, aur tests).
        var provider = config["Database:Provider"] ?? "SqlServer";
        var connection = config.GetConnectionString("Default")
            ?? throw new InvalidOperationException("ConnectionStrings:Default set nahi hai");
        services.AddDbContext<AppDbContext>(o =>
        {
            if (provider.Equals("Sqlite", StringComparison.OrdinalIgnoreCase)) o.UseSqlite(connection);
            else o.UseSqlServer(connection, sql => sql.EnableRetryOnFailure(5));
        });

        services.AddOptions<JwtOptions>()
            .Bind(config.GetSection(JwtOptions.Section))
            .Validate(o => o.SigningKey.Length >= 32, "Jwt:SigningKey kam se kam 32 characters ka chahiye")
            .ValidateOnStart();
        services.Configure<ContentOptions>(config.GetSection(ContentOptions.Section));

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<TokenService>();
        services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
        services.AddScoped<AuthService>();
        services.AddScoped<ProgressService>();
        services.AddScoped<ContentSyncService>();
        return services;
    }
}
