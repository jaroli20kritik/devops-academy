// JAAN-BOOJH KAR duplicate code (copy-paste detection lesson ke liye).
namespace Ems.Application.Reports;

public class EmployeeReportService
{
    public string BuildDepartmentReport(IEnumerable<Employee> employees, string department)
    {
        var lines = new List<string>();
        foreach (var e in employees.Where(x => x.Department == department))
        {
            var fullName = $"{e.FirstName} {e.LastName}".Trim();
            var salary = e.Salary.ToString("N2");
            var status = e.IsActive ? "Active" : "Inactive";
            lines.Add($"{e.EmployeeCode},{fullName},{salary},{status}");
        }
        lines.Insert(0, "Code,Name,Salary,Status");
        return string.Join(Environment.NewLine, lines);
    }

    public string BuildLocationReport(IEnumerable<Employee> employees, string location)
    {
        var lines = new List<string>();
        foreach (var e in employees.Where(x => x.Location == location))
        {
            var fullName = $"{e.FirstName} {e.LastName}".Trim();
            var salary = e.Salary.ToString("N2");
            var status = e.IsActive ? "Active" : "Inactive";
            lines.Add($"{e.EmployeeCode},{fullName},{salary},{status}");
        }
        lines.Insert(0, "Code,Name,Salary,Status");
        return string.Join(Environment.NewLine, lines);
    }
}
