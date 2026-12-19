import assert from "node:assert/strict";
import test from "node:test";
import { projectLinkInput } from "../src/modules/work/project-link-rules.ts";

test("project links accept trimmed HTTP and HTTPS addresses", () => {
  const parsed = projectLinkInput.safeParse({
    title: "  Design brief  ",
    url: "  https://example.com/brief  ",
    description: "  Latest approved brief  ",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.title, "Design brief");
    assert.equal(parsed.data.url, "https://example.com/brief");
    assert.equal(parsed.data.description, "Latest approved brief");
  }
  assert.equal(projectLinkInput.safeParse({ title: "Wiki", url: "http://intranet.local" }).success, true);
});

test("project links reject unsafe schemes and embedded credentials", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,<script>",
    "ftp://example.com/file",
    "https://user:secret@example.com/brief",
    "not a URL",
  ]) {
    assert.equal(projectLinkInput.safeParse({ title: "Reference", url }).success, false, url);
  }
});

test("project link labels, URLs, and descriptions enforce size limits", () => {
  assert.equal(projectLinkInput.safeParse({ title: "x", url: "https://example.com" }).success, false);
  assert.equal(projectLinkInput.safeParse({ title: "Valid", url: "https://example.com/" + "x".repeat(2050) }).success, false);
  assert.equal(projectLinkInput.safeParse({ title: "Valid", url: "https://example.com", description: "x".repeat(501) }).success, false);
});