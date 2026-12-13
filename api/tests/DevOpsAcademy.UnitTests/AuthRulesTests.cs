using DevOpsAcademy.Application.Auth;

namespace DevOpsAcademy.UnitTests;

public class AuthRulesTests
{
    [Fact]
    public void Valid_registration_has_no_errors() =>
        Assert.Empty(AuthRules.ValidateRegister(new RegisterRequest("dev@example.com", "Dev", "longenough")));

    [Theory]
    [InlineData("not-an-email", "Dev", "longenough", "email")]
    [InlineData("dev@example.com", "  ", "longenough", "displayName")]
    [InlineData("dev@example.com", "Dev", "short", "password")]
    public void Invalid_registration_reports_field(string email, string name, string password, string field) =>
        Assert.Contains(field, AuthRules.ValidateRegister(new RegisterRequest(email, name, password)).Keys);

    [Fact]
    public void Email_is_normalized() => Assert.Equal("dev@example.com", AuthRules.NormalizeEmail("  Dev@Example.COM "));
}
