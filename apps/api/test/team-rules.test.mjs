import assert from "node:assert/strict";
import test from "node:test";
import { createTeamInput, teamMemberInput, updateTeamInput } from "../src/modules/teams/team-rules.ts";

const firstId = "04f16d48-e143-48b3-8498-6aaf149fc5fc";
const secondId = "c1538d16-f49a-4ef0-b56c-760324d3ea91";

test("team input trims and normalizes names and descriptions", () => {
  const parsed = createTeamInput.parse({
    name: "  Client   Success ",
    description: "  Owns customer onboarding  ",
    memberIds: [firstId, secondId],
  });
  assert.equal(parsed.name, "Client Success");
  assert.equal(parsed.description, "Owns customer onboarding");
  assert.deepEqual(parsed.memberIds, [firstId, secondId]);
});

test("team creation defaults members and rejects invalid or duplicate member IDs", () => {
  assert.deepEqual(createTeamInput.parse({ name: "Operations" }).memberIds, []);
  assert.equal(createTeamInput.safeParse({ name: "A" }).success, false);
  assert.equal(createTeamInput.safeParse({ name: "x".repeat(81) }).success, false);
  assert.equal(createTeamInput.safeParse({ name: "Operations", memberIds: [firstId, firstId] }).success, false);
  assert.equal(createTeamInput.safeParse({ name: "Operations", memberIds: ["not-a-uuid"] }).success, false);
});

test("team updates require at least one valid field", () => {
  assert.equal(updateTeamInput.safeParse({}).success, false);
  assert.equal(updateTeamInput.safeParse({ name: "   " }).success, false);
  assert.deepEqual(updateTeamInput.parse({ description: "  Updated purpose " }), { description: "Updated purpose" });
});

test("member management accepts only UUID user IDs", () => {
  assert.deepEqual(teamMemberInput.parse({ userId: firstId }), { userId: firstId });
  assert.equal(teamMemberInput.safeParse({ userId: "user-1" }).success, false);
});