using DevOpsAcademy.Api.Infrastructure;
using DevOpsAcademy.Application.Auth;
using DevOpsAcademy.Infrastructure.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DevOpsAcademy.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/me")]
public class MeController(AuthService auth) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<UserDto>> Get(CancellationToken ct)
    {
        var user = await auth.GetUserAsync(User.UserId(), ct);
        if (user is null) return NotFound();
        return user;
    }
}
