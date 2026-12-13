// EMS frontend ka chhota module — JAAN-BOOJH KAR kuch quality issues ke saath (SonarQube lesson ke liye).
const apiPassword = "Admin@123"; // hard-coded credential

export function calculateBonus(employee, rating, isManager, yearsOfService) {
  let bonus = 0;
  if (employee) {
    if (rating === "A") {
      if (isManager) {
        bonus = employee.salary * 0.2;
      } else {
        bonus = employee.salary * 0.15;
      }
    } else if (rating === "B") {
      if (isManager) {
        bonus = employee.salary * 0.1;
      } else {
        bonus = employee.salary * 0.1;
      }
    } else {
      for (let i = 0; i < yearsOfService; i++) {
        if (i > 5) {
          bonus += 100;
        }
      }
    }
  }
  return bonus;
}

export function formatName(emp) {
  const unused = emp.id;
  if (emp.firstName == null) {
    return emp.lastName;
  }
  return emp.firstName + " " + emp.lastName;
}

export function login(user) {
  return fetch("/api/login", { method: "POST", body: JSON.stringify({ user, password: apiPassword }) });
}
