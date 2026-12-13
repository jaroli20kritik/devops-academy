using System.Net.Mail;

namespace DevOpsAcademy.Application.Auth;

public record RegisterRequest(string Email, string DisplayName, string Password);
public record LoginRequest(string Email, string Password);

public record UserDto(Guid Id, string Email, string DisplayName, string Theme, int CurrentLevel);

public record AuthResponse(string AccessToken, DateTime ExpiresAt, UserDto User);

/// <summary>Auth input rules — controller aur tests dono yahi use karte hain.</summary>
public static class AuthRules
{
    public const int MinPasswordLength = 8;
    public const int MaxDisplayNameLength = 60;

    public static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();

    /// <summary>Galti ho to field → message; sab theek ho to khaali dictionary.</summary>
    public static Dictionary<string, string[]> ValidateRegister(RegisterRequest r)
    {
        var errors = new Dictionary<string, string[]>();
        if (!IsValidEmail(r.Email))
            errors["email"] = ["Valid email address chahiye."];
        var name = r.DisplayName?.Trim() ?? "";
        if (name.Length is 0 or > MaxDisplayNameLength)
            errors["displayName"] = [$"Display name 1 se {MaxDisplayNameLength} characters ka hona chahiye."];
        if (string.IsNullOrEmpty(r.Password) || r.Password.Length < MinPasswordLength)
            errors["password"] = [$"Password kam se kam {MinPasswordLength} characters ka hona chahiye."];
        return errors;
    }

    public static bool IsValidEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email) || email.Length > 254) return false;
        try
        {
            var addr = new MailAddress(email.Trim());
            return addr.Address == email.Trim() && addr.Host.Contains('.');
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
