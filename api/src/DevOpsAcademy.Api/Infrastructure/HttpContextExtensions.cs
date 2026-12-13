using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace DevOpsAcademy.Api.Infrastructure;

public static class HttpContextExtensions
{
    public const string RefreshCookie = "dla_refresh";

    public static Guid UserId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? throw new InvalidOperationException("sub claim missing"));

    /// <summary>
    /// Refresh token HttpOnly cookie mein: JavaScript isse padh nahi sakta (XSS se safe),
    /// aur Path sirf /api/v1/auth hai to baaki requests ke saath jata bhi nahi.
    /// </summary>
    public static void SetRefreshCookie(this HttpResponse res, string token, DateTime expires) =>
        res.Cookies.Append(RefreshCookie, token, new CookieOptions
        {
            HttpOnly = true,
            Secure = res.HttpContext.Request.IsHttps,
            SameSite = SameSiteMode.Strict,
            Path = "/api/v1/auth",
            Expires = expires,
        });

    public static void ClearRefreshCookie(this HttpResponse res) =>
        res.Cookies.Delete(RefreshCookie, new CookieOptions { Path = "/api/v1/auth" });
}
