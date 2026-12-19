import assert from "node:assert/strict";
import test from "node:test";
import { checkoutInputSchema } from "../src/modules/phase2/attendance-rules.ts";

test("checkout summaries are trimmed and capped at 500 characters", () => {
  const startedAt = "2026-12-19T15:54:23.800Z";
  assert.deepEqual(checkoutInputSchema.parse({ summary: "  Finished review  ", startedAt }), {
    summary: "Finished review",
    startedAt,
  });
  assert.equal(checkoutInputSchema.safeParse({ summary: "x".repeat(500), startedAt }).success, true);
  assert.equal(checkoutInputSchema.safeParse({ summary: "x".repeat(501), startedAt }).success, false);
});

test("checkout requires a non-empty summary and a valid timestamp", () => {
  assert.equal(checkoutInputSchema.safeParse({ summary: "   ", startedAt: "2026-12-19T15:54:23.800Z" }).success, false);
  assert.equal(checkoutInputSchema.safeParse({ summary: "Finished review", startedAt: "not-a-timestamp" }).success, false);
});
