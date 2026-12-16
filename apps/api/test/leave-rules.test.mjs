import assert from "node:assert/strict";
import test from "node:test";
import { businessDaysInclusive, leaveDateRangeSchema, leaveDateSchema } from "../src/modules/phase2/leave-rules.ts";

test("leave dates must be real calendar dates", () => {
  assert.equal(leaveDateSchema.safeParse("2026-02-28").success, true);
  assert.equal(leaveDateSchema.safeParse("2026-02-29").success, false);
  assert.equal(leaveDateSchema.safeParse("2026-13-01").success, false);
  assert.equal(leaveDateSchema.safeParse("0000-01-01").success, false);
});

test("leave date ranges include both endpoints and cannot be reversed", () => {
  assert.equal(leaveDateRangeSchema.safeParse({ startDate: "2026-03-02", endDate: "2026-03-02" }).success, true);
  assert.equal(leaveDateRangeSchema.safeParse({ startDate: "2026-03-03", endDate: "2026-03-02" }).success, false);
});

test("leave balances count weekdays and exclude weekend days", () => {
  assert.equal(businessDaysInclusive("2026-01-05", "2026-01-11"), 5);
  assert.equal(businessDaysInclusive("2026-01-10", "2026-01-11"), 0);
  assert.equal(businessDaysInclusive("2026-01-05", "2026-01-05"), 1);
  assert.equal(businessDaysInclusive("2026-01-06", "2026-01-05"), 0);
});
