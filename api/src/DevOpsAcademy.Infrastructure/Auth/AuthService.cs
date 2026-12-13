using DevOpsAcademy.Application.Auth;
using DevOpsAcademy.Domain.Entities;
using DevOpsAcademy.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DevOpsAcademy.Infrastructure.Auth;

public enum AuthError
{
    None,
    EmailTaken,
    InvalidCredentials,
    InvalidRefreshToken,
}

public record AuthResult(AuthError Error, AuthResponse? Response = null, string? RefreshToken = null, DateTime? RefreshExpiresAt = null)
{
    public bool Ok => Error == AuthError.None;
}

public class AuthService(AppDbContext db, TokenService tokens, IPasswordHasher<User> hasher, TimeProvider time)
{
    private DateTime Now => time.GetUtcNow().UtcDateTime;

    public async Task<AuthResult> RegisterAsync(RegisterRequest r, CancellationToken ct)
    {
        var email = AuthRules.NormalizeEmail(r.Email);
        if (await db.Users.AnyAsync(u => u.Email == email, ct))
            return new AuthResult(AuthError.EmailTaken);

        var user = new User { Email = email, DisplayName = r.DisplayName.Trim(), CreatedAt = Now, LastLoginAt = Now };
        user.PasswordHash = hasher.HashPassword(user, r.Password);
        db.Users.Add(user);
        return await IssueAsync(user, ct);
    }

    public async Task<AuthResult> LoginAsync(LoginRequest r, CancellationToken ct)
    {
        var email = AuthRules.NormalizeEmail(r.Email ?? "");
        var user = await db.Users.SingleOrDefaultAsync(u => u.Email == email, ct);
        if (user is null)
        {
            // User na ho tab bhi hash chalao, taaki response time se pata na chale ki email exist karta hai.
            hasher.HashPassword(new User(), r.Password ?? "");
            return new AuthResult(AuthError.InvalidCredentials);
        }

        var check = hasher.VerifyHashedPassword(user, user.PasswordHash, r.Password ?? "");
        if (check == PasswordVerificationResult.Failed)
            return new AuthResult(AuthError.InvalidCredentials);
        if (check == PasswordVerificationResult.SuccessRehashNeeded)
            user.PasswordHash = hasher.HashPassword(user, r.Password!);

        user.LastLoginAt = Now;
        return await IssueAsync(user, ct);
    }

    /// <summary>
    /// Refresh token rotation: har refresh pe purana token revoke, naya issue.
    /// Revoked token dobara aaye (chori hone ka sign) to us user ke saare tokens revoke.
    /// </summary>
    public async Task<AuthResult> RefreshAsync(string? rawToken, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(rawToken)) return new AuthResult(AuthError.InvalidRefreshToken);
        var hash = TokenService.Hash(rawToken);
        var stored = await db.RefreshTokens.Include(t => t.User).SingleOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (stored is null) return new AuthResult(AuthError.InvalidRefreshToken);

        if (stored.RevokedAt is not null)
        {
            await RevokeAllAsync(stored.UserId, ct);
            return new AuthResult(AuthError.InvalidRefreshToken);
        }
        if (!stored.IsActive(Now)) return new AuthResult(AuthError.InvalidRefreshToken);

        var result = await IssueAsync(stored.User, ct, replacing: stored);
        return result;
    }

    public async Task LogoutAsync(string? rawToken, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(rawToken)) return;
        var hash = TokenService.Hash(rawToken);
        var stored = await db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (stored is { RevokedAt: null })
        {
            stored.RevokedAt = Now;
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task<UserDto?> GetUserAsync(Guid id, CancellationToken ct) =>
        await db.Users.Where(u => u.Id == id).Select(u => ToDto(u)).SingleOrDefaultAsync(ct);

    private async Task RevokeAllAsync(Guid userId, CancellationToken ct)
    {
        var active = await db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null).ToListAsync(ct);
        foreach (var t in active) t.RevokedAt = Now;
        await db.SaveChangesAsync(ct);
    }

    private async Task<AuthResult> IssueAsync(User user, CancellationToken ct, RefreshToken? replacing = null)
    {
        var (access, expires) = tokens.CreateAccessToken(user);
        var (raw, hash) = tokens.CreateRefreshToken();
        var refreshExpires = tokens.RefreshExpiry();
        db.RefreshTokens.Add(new RefreshToken { UserId = user.Id, TokenHash = hash, ExpiresAt = refreshExpires, CreatedAt = Now });
        if (replacing is not null)
        {
            replacing.RevokedAt = Now;
            replacing.ReplacedByTokenHash = hash;
        }
        await db.SaveChangesAsync(ct);
        return new AuthResult(AuthError.None, new AuthResponse(access, expires, ToDto(user)), raw, refreshExpires);
    }

    private static UserDto ToDto(User u) => new(u.Id, u.Email, u.DisplayName, u.Theme, u.CurrentLevel);
}
