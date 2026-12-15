import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function source(relativePath: string) {
  return readFile(new URL(relativePath, import.meta.url), "utf8");
}

test("projects and tasks are permission-guarded and validate related active records", async () => {
  const [controller, service] = await Promise.all([
    source("../src/modules/projects/projects.controller.ts"),
    source("../src/modules/projects/projects.service.ts"),
  ]);
  assert.match(controller, /@RequirePermission\("projects", "view"\)/);
  assert.match(controller, /@RequirePermission\("projects", "create"\)/);
  assert.match(controller, /@RequirePermission\("projects", "edit"\)/);
  assert.match(controller, /@RequirePermission\("projects", "delete"\)/);
  assert.match(service, /eq\(schema\.clients\.status, "active"\)/);
  assert.match(service, /eq\(schema\.employees\.status, "active"\)/);
  assert.match(service, /isNull\(schema\.clients\.deletedAt\)/);
  assert.match(service, /isNull\(schema\.employees\.deletedAt\)/);
});

test("project and task changes audit transactional writes", async () => {
  const service = await source("../src/modules/projects/projects.service.ts");
  assert.match(service, /db\.transaction\(async \(tx\)/);
  assert.match(service, /module: "projects"/);
  assert.match(service, /summary: `Created project/);
  assert.match(service, /summary: `Created task/);
  assert.match(service, /deletedAt: new Date\(\)/);
});
