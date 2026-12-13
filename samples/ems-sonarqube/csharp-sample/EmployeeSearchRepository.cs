// JAAN-BOOJH KAR insecure (security hotspot / taint analysis lesson ke liye). Production mein mat likhna.
using IBM.Data.Db2;

namespace Ems.Infrastructure.Db2;

public class EmployeeSearchRepository(Db2Connection connection)
{
    // BAD: user input string concatenation se SQL — SQL injection
    public Db2DataReader SearchByName(string name)
    {
        var cmd = connection.CreateCommand();
        cmd.CommandText = "SELECT EMP_CODE, FIRST_NAME FROM EMS.EMPLOYEE WHERE LAST_NAME = '" + name + "'";
        return cmd.ExecuteReader();
    }

    // GOOD: parameter
    public Db2DataReader SearchByNameSafe(string name)
    {
        var cmd = connection.CreateCommand();
        cmd.CommandText = "SELECT EMP_CODE, FIRST_NAME FROM EMS.EMPLOYEE WHERE LAST_NAME = @name";
        cmd.Parameters.Add(new Db2Parameter("@name", name));
        return cmd.ExecuteReader();
    }
}
