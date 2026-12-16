import { NotFoundException } from "@nestjs/common";
import { createReadStream } from "node:fs";
import { access, mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";

function localPath(storageKey: string) {
  const root = resolve(process.env.UPLOAD_DIR ?? "./storage");
  const target = resolve(root, storageKey);
  const pathFromRoot = relative(root, target);
  if (!pathFromRoot || pathFromRoot.startsWith("..") || isAbsolute(pathFromRoot)) {
    throw new NotFoundException("File not found");
  }
  return target;
}

export async function writePrivateFile(storageKey: string, contents: Buffer) {
  const target = localPath(storageKey);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents, { flag: "wx" });
}

export async function openPrivateFile(storageKey: string) {
  const target = localPath(storageKey);
  try {
    await access(target);
  } catch {
    throw new NotFoundException("File not found");
  }
  return createReadStream(target);
}

export async function deletePrivateFile(storageKey: string) {
  try {
    await unlink(localPath(storageKey));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
