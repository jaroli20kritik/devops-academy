using System.Text;
using System.Threading.RateLimiting;
using DevOpsAcademy.Api.Infrastructure;
using DevOpsAcademy.Infrastructure;
using DevOpsAcademy.Infrastructure.Auth;
using DevOpsAcademy.Infrastructure.Content;
using DevOpsAcademy.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Prometheus;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database", tags: ["ready"]);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();
// JwtOptions DI se aate hain, isliye bearer options alag se configure karte hain.
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((o, jwt) =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = jwt.Value.Issuer,
            ValidAudience = jwt.Value.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Value.SigningKey)),
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = "name",
        };
    });
builder.Services.AddAuthorization();

// nginx ke peeche: asli client IP aur https scheme X-Forwarded-* headers se lo
// (refresh cookie ka Secure flag Request.IsHttps pe depend karta hai).
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // API ka port bahar publish nahi hota; sirf compose / cluster network ka proxy isse baat karta hai.
    o.KnownNetworks.Clear();
    o.KnownProxies.Clear();
});

// Brute-force se bachne ke liye: auth endpoints pe IP ke hisaab se limited requests / minute.
var authPerMinute = builder.Configuration.GetValue("RateLimit:AuthPerMinute", 10);
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = authPerMinute, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();

app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseHttpMetrics();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/api/v1/health/live", new() { Predicate = _ => false });
app.MapHealthChecks("/api/v1/health/ready", new() { Predicate = c => c.Tags.Contains("ready") });
// Prometheus scrape endpoint. nginx isse public nahi karta — sirf cluster / compose network ke andar.
app.MapMetrics("/metrics");

if (!app.Environment.IsEnvironment("Testing"))
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var log = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    await DatabaseInitializer.InitializeAsync(db, log);
    var content = scope.ServiceProvider.GetRequiredService<IOptions<ContentOptions>>().Value;
    await scope.ServiceProvider.GetRequiredService<ContentSyncService>().SyncFromFileAsync(content.ManifestPath, CancellationToken.None);
}

app.Run();

/// <summary>Integration tests (WebApplicationFactory) ke liye public.</summary>
public partial class Program { }
