import { NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { createReadStream } from "node:fs";
import { access, mkdir, unlink, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { dirname, isAbsolute, relative, resolve } from "node:path";

function blobConfigured() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

function usesPrivateBlob() {
  const configured = blobConfigured();
  if (process.env.VERCEL === "1" && !configured) {
    throw new ServiceUnavailableException("Connect a private Vercel Blob store before using file storage.");
  }
  return configured;
}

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
  if (usesPrivateBlob()) {
    const { put } = await import("@vercel/blob");
    await put(storageKey, contents, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
    });
    return;
  }

  const target = localPath(storageKey);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents, { flag: "wx" });
}

export async function openPrivateFile(storageKey: string) {
  if (usesPrivateBlob()) {
    const { get } = await import("@vercel/blob");
    const result = await get(storageKey, { access: "private" });
    if (result?.statusCode !== 200 || !result.stream) throw new NotFoundException("File not found");
    return Readable.fromWeb(result.stream as unknown as NodeReadableStream);
  }

  const target = localPath(storageKey);
  try {
    await access(target);
  } catch {
    throw new NotFoundException("File not found");
  }
  return createReadStream(target);
}

export async function deletePrivateFile(storageKey: string) {
  if (usesPrivateBlob()) {
    const { del } = await import("@vercel/blob");
    await del(storageKey);
    return;
  }

  try {
    await unlink(localPath(storageKey));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
