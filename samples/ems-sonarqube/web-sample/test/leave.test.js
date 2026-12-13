import { test } from "node:test";
import assert from "node:assert/strict";
import { leaveBalance, leaveType } from "../src/leave.js";

test("balance with carry forward cap", () => {
  assert.equal(leaveBalance(20, 5, 15), 25);
});

test("short leave", () => {
  assert.equal(leaveType(3), "short");
});
