using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DevOpsAcademy.Application.Auth;
using DevOpsAcademy.Application.Progress;
using DevOpsAcademy.Infrastructure.Content;
using DevOpsAcademy.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DevOpsAcademy.IntegrationTests;

public class ApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static string NewEmail() => $"dev-{Guid.NewGuid():N}@example.com";

    private async Task<(HttpClient Client, AuthResponse Auth)> RegisterAsync()
    {
        var client = factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(NewEmail(), "Dev User", "password123"));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return (client, auth);
    }

    [Fact]
    public async Task Health_live_is_ok()
    {
        var res = await factory.CreateClient().GetAsync("/api/v1/health/live");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    [Fact]
    public async Task Register_sets_httponly_refresh_cookie_and_returns_user()
    {
        var client = factory.CreateClient();
        var email = NewEmail();
        var res = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(email.ToUpperInvariant(), "Dev", "password123"));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var cookie = Assert.Single(res.Headers.GetValues("Set-Cookie"));
        Assert.Contains("dla_refresh=", cookie);
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("path=/api/v1/auth", cookie, StringComparison.OrdinalIgnoreCase);
        var body = await res.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.Equal(email, body!.User.Email);
    }

    [Fact]
    public async Task Duplicate_email_is_conflict_and_weak_password_is_400()
    {
        var client = factory.CreateClient();
        var email = NewEmail();
        await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(email, "Dev", "password123"));
        var dup = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(email, "Dev", "password123"));
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
        var weak = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(NewEmail(), "Dev", "short"));
        Assert.Equal(HttpStatusCode.BadRequest, weak.StatusCode);
    }

    [Fact]
    public async Task Login_with_wrong_password_is_401()
    {
        var client = factory.CreateClient();
        var email = NewEmail();
        await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(email, "Dev", "password123"));
        var res = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, "wrong-password"));
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
        var ok = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, "password123"));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
    }

    private static string RefreshCookieValue(HttpResponseMessage res)
    {
        var header = Assert.Single(res.Headers.GetValues("Set-Cookie"));
        return header.Split(';')[0]; // "dla_refresh=<token>"
    }

    private HttpClient RawClient(string cookie)
    {
        var c = factory.CreateClient(new() { HandleCookies = false });
        c.DefaultRequestHeaders.Add("Cookie", cookie);
        return c;
    }

    [Fact]
    public async Task Refresh_rotates_token_and_reuse_of_old_token_revokes_session()
    {
        var client = factory.CreateClient(new() { HandleCookies = false });
        var reg = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(NewEmail(), "Dev", "password123"));
        var original = RefreshCookieValue(reg);

        // 1. Normal refresh: naya token milta hai.
        var first = await RawClient(original).PostAsync("/api/v1/auth/refresh", null);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        var rotated = RefreshCookieValue(first);
        Assert.NotEqual(original, rotated);

        // 2. Purana token dobara (jaise kisi ne chura liya ho) → 401.
        var reuse = await RawClient(original).PostAsync("/api/v1/auth/refresh", null);
        Assert.Equal(HttpStatusCode.Unauthorized, reuse.StatusCode);

        // 3. Reuse detect hone pe naya token bhi revoke ho jata hai → user ko dobara login karna padega.
        var afterTheft = await RawClient(rotated).PostAsync("/api/v1/auth/refresh", null);
        Assert.Equal(HttpStatusCode.Unauthorized, afterTheft.StatusCode);
    }

    [Fact]
    public async Task Logout_revokes_refresh_token()
    {
        var client = factory.CreateClient(new() { HandleCookies = false });
        var reg = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(NewEmail(), "Dev", "password123"));
        var cookie = RefreshCookieValue(reg);
        var logout = await RawClient(cookie).PostAsync("/api/v1/auth/logout", null);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        var refresh = await RawClient(cookie).PostAsync("/api/v1/auth/refresh", null);
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
    }

    [Fact]
    public async Task Progress_requires_auth()
    {
        var res = await factory.CreateClient().GetAsync("/api/v1/progress");
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Update_progress_and_summary()
    {
        var (client, _) = await RegisterAsync();
        var put = await client.PutAsJsonAsync("/api/v1/progress/lessons/git-github/git-basics/what-is-git", new UpdateProgressRequest("Completed"));
        Assert.Equal(HttpStatusCode.NoContent, put.StatusCode);

        var list = await client.GetFromJsonAsync<ProgressListResponse>("/api/v1/progress");
        var item = Assert.Single(list!.Lessons);
        Assert.Equal("git-github/git-basics/what-is-git", item.LessonKey);
        Assert.Equal("Completed", item.Status);
        Assert.NotNull(item.CompletedAt);

        var summary = await client.GetFromJsonAsync<ProgressSummaryDto>("/api/v1/progress/summary");
        Assert.Equal(new ProgressSummaryDto(3, 1, 2, 33, 2), summary);
    }

    [Fact]
    public async Task Unknown_lesson_is_404_and_bad_status_is_400()
    {
        var (client, _) = await RegisterAsync();
        var missing = await client.PutAsJsonAsync("/api/v1/progress/lessons/docker/x/nope", new UpdateProgressRequest("Completed"));
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        var bad = await client.PutAsJsonAsync("/api/v1/progress/lessons/docker/docker-basics/what-is-docker", new UpdateProgressRequest("Done"));
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    [Fact]
    public async Task Import_guest_merges_and_ignores_unknown_lessons()
    {
        var (client, _) = await RegisterAsync();
        await client.PutAsJsonAsync("/api/v1/progress/lessons/docker/docker-basics/what-is-docker", new UpdateProgressRequest("Completed"));

        var guest = new ImportGuestRequest(
        [
            new LessonProgressDto("docker/docker-basics/what-is-docker", "InProgress", DateTime.UtcNow.AddMinutes(-1), null),
            new LessonProgressDto("git-github/git-basics/what-is-git", "InProgress", DateTime.UtcNow.AddMinutes(-5), null),
            new LessonProgressDto("deleted/old/lesson", "Completed", DateTime.UtcNow, DateTime.UtcNow),
        ]);
        var res = await client.PostAsJsonAsync("/api/v1/progress/import-guest", guest);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var merged = (await res.Content.ReadFromJsonAsync<ProgressListResponse>())!.Lessons.ToDictionary(l => l.LessonKey);

        Assert.Equal(2, merged.Count);
        Assert.Equal("Completed", merged["docker/docker-basics/what-is-docker"].Status);
        Assert.Equal("InProgress", merged["git-github/git-basics/what-is-git"].Status);
    }

    [Fact]
    public async Task Content_sync_is_idempotent()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var sync = scope.ServiceProvider.GetRequiredService<ContentSyncService>();
        var again = await sync.SyncAsync(ApiFactory.SampleManifest, CancellationToken.None);
        Assert.Equal(0, again.Unpublished);

        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(3, await db.Lessons.CountAsync());
        var docker = await db.Modules.Include(m => m.Prerequisites).SingleAsync(m => m.Slug == "docker");
        Assert.Single(docker.Prerequisites);
    }

    [Fact]
    public async Task Modules_endpoint_lists_course_structure()
    {
        var res = await factory.CreateClient().GetFromJsonAsync<List<Dictionary<string, object>>>("/api/v1/modules");
        Assert.Equal(2, res!.Count);
    }
}
