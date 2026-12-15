import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function source(relativePath: string) {
  return readFile(new URL(relativePath, import.meta.url), "utf8");
}

test("A1 rejects disabled and deleted sessions at every configured entry point", async () => {
  const [guard, apiAuth, webAuth, access, realtime] = await Promise.all([
    source("../src/common/access.guard.ts"),
    source("../src/modules/auth/auth.ts"),
    source("../../web/src/lib/auth.ts"),
    source("../src/modules/access/access.service.ts"),
    source("../src/realtime.ts"),
  ]);
  assert.match(guard, /import \{ and, eq, isNull \}/);
  assert.match(guard, /eq\(schema\.users\.status, "active"\)/);
  assert.match(guard, /isNull\(schema\.users\.deletedAt\)/);
  assert.match(apiAuth, /requireActiveUser\(session\.userId\)/);
  assert.match(apiAuth, /eq\(schema\.users\.status, "active"\)/);
  assert.match(apiAuth, /isNull\(schema\.users\.deletedAt\)/);
  assert.match(realtime, /eq\(schema\.users\.status, "active"\)/);
  assert.match(realtime, /isNull\(schema\.users\.deletedAt\)/);
});

test("A1 invitation, activation, revocation, and socket-disconnect safeguards remain configured", async () => {
  const [webAuth, access, realtime] = await Promise.all([
    source("../../web/src/lib/auth.ts"),
    source("../src/modules/access/access.service.ts"),
    source("../src/realtime.ts"),
  ]);
  assert.match(webAuth, /disableSignUp: true/);
  assert.match(access, /status: "invited"/);
  assert.match(access, /status: "disabled"/);
  assert.match(access, /status !== "active"\) await tx\.delete\(schema\.authSessions\)/);
  assert.match(access, /status: "active" \| "disabled"/);
  assert.match(access, /disconnectUser\(id\)/);
  assert.match(realtime, /socket\.data\.userId = session\.user\.id/);
  assert.match(realtime, /socket\.disconnect\(true\)/);
});

test("A2 download and export safeguards remain configured", async () => {
  const [jobs, assets, worker, clientPage, employeePage] = await Promise.all([
    source("../src/modules/jobs/jobs.controller.ts"),
    source("../src/common/asset-access.service.ts"),
    source("../src/worker.ts"),
    source("../../web/src/app/(erp)/clients/[clientId]/page.tsx"),
    source("../../web/src/app/(erp)/employees/[employeeId]/page.tsx"),
  ]);
  assert.match(jobs, /isAbsolute\(asset\.storageKey\)/);
  assert.match(jobs, /relative\(realRoot, realTarget\)/);
  assert.match(jobs, /await stat\(target\)\.catch/);
  assert.match(assets, /eq\(schema\.clients\.status, "active"\)/);
  assert.match(assets, /eq\(schema\.employees\.status, "active"\)/);
  assert.match(assets, /resources\.length !== 1/);
  assert.match(assets, /isNull\(schema\.clients\.deletedAt\)/);
  assert.match(assets, /isNull\(schema\.employees\.deletedAt\)/);
  assert.match(worker, /reports\/\$\{randomUUID\(\)\}-\$\{filename\}/);
  assert.doesNotMatch(clientPage, /Only the uploader or a Super Admin/);
  assert.doesNotMatch(employeePage, /Only the uploader or a Super Admin/);
});
