import assert from "node:assert/strict";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { deletePrivateFile, openPrivateFile, writePrivateFile } from "../src/common/file-storage.ts";

test("local file storage writes, reads, and deletes files", async () => {
  const directory = await mkdtemp(join(tmpdir(), "vallyron-storage-"));
  const previousUploadDir = process.env.UPLOAD_DIR;
  const storageKey = "receipts/test.pdf";
  const expected = Buffer.from("private receipt contents");
  process.env.UPLOAD_DIR = directory;

  try {
    await writePrivateFile(storageKey, expected);
    const stream = await openPrivateFile(storageKey);
    const chunks = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    assert.deepEqual(Buffer.concat(chunks), expected);

    await deletePrivateFile(storageKey);
    await assert.rejects(access(join(directory, storageKey)));
    await assert.rejects(openPrivateFile(storageKey), /File not found/);
    await assert.rejects(writePrivateFile("../outside.pdf", expected), /File not found/);
  } finally {
    if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previousUploadDir;
    await rm(directory, { recursive: true, force: true });
  }
});
