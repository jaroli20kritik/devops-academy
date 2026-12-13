using DevOpsAcademy.Api.Infrastructure;
using DevOpsAcademy.Application.Auth;
using DevOpsAcademy.Infrastructure.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace DevOpsAcademy.Api.Controllers;

[ApiController]
[Route("api/v1/auth")]
[EnableRateLimiting("auth")]
public class AuthController(AuthService auth) : ControllerBase
{
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request, CancellationToken ct)
    {
        var errors = AuthRules.ValidateRegister(request);
        if (errors.Count > 0) return ValidationProblem(new ValidationProblemDetails(errors));

        var result = await auth.RegisterAsync(request, ct);
        if (result.Error == AuthError.EmailTaken)
            return Problem(statusCode: StatusCodes.Status409Conflict, title: "Is email se account pehle se bana hai.");
        return Issue(result, StatusCodes.Status201Created);
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request, CancellationToken ct)
    {
        var result = await auth.LoginAsync(request, ct);
        if (!result.Ok) return Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Email ya password galat hai.");
        return Issue(result, StatusCodes.Status200OK);
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(CancellationToken ct)
    {
        var result = await auth.RefreshAsync(Request.Cookies[HttpContextExtensions.RefreshCookie], ct);
        if (!result.Ok)
        {
            Response.ClearRefreshCookie();
            return Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Session expire ho gaya. Dobara login karo.");
        }
        return Issue(result, StatusCodes.Status200OK);
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        await auth.LogoutAsync(Request.Cookies[HttpContextExtensions.RefreshCookie], ct);
        Response.ClearRefreshCookie();
        return NoContent();
    }

    private ObjectResult Issue(AuthResult result, int status)
    {
        Response.SetRefreshCookie(result.RefreshToken!, result.RefreshExpiresAt!.Value);
        return StatusCode(status, result.Response);
    }
}
