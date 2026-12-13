namespace DevOpsAcademy.Infrastructure.Auth;

public class JwtOptions
{
    public const string Section = "Jwt";

    public string Issuer { get; set; } = "devops-academy";
    public string Audience { get; set; } = "devops-academy-web";

    /// <summary>Kam se kam 32 characters. Kabhi Git mein commit mat karo — env variable / user-secrets / Key Vault se do.</summary>
    public string SigningKey { get; set; } = "";
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 14;
}
