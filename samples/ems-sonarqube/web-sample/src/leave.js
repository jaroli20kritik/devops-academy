// EMS: leave balance rules (clean module, coverage demo ke liye)
export function leaveBalance(entitled, taken, carryForward = 0) {
  if (entitled < 0 || taken < 0) {
    throw new Error("negative values not allowed");
  }
  const balance = entitled + Math.min(carryForward, 10) - taken;
  return balance < 0 ? 0 : balance;
}

export function leaveType(days) {
  if (days <= 1) return "casual";
  if (days <= 5) return "short";
  return "long";
}
