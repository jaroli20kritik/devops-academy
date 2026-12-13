"""SQL injection demo — SQLite (DB2 ki jagah, sirf concept ke liye). Concatenation vs parameter."""
import sqlite3, sys

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE employee (emp_code TEXT, first_name TEXT, last_name TEXT, salary INT)")
db.executemany("INSERT INTO employee VALUES (?,?,?,?)",
               [("E001", "Ravi", "Sharma", 90000), ("E002", "Anita", "Rao", 120000), ("E003", "John", "Dsouza", 75000)])

name = sys.argv[1]
bad_sql = "SELECT emp_code, first_name, salary FROM employee WHERE last_name = '" + name + "'"
print("BAD  sql :", bad_sql)
print("BAD  rows:", db.execute(bad_sql).fetchall())
print("SAFE rows:", db.execute("SELECT emp_code, first_name, salary FROM employee WHERE last_name = ?", (name,)).fetchall())
