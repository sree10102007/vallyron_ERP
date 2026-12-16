import { defineConfig } from "drizzle-kit";
import { existsSync } from "node:fs";
import path from "node:path";
import { config } from "dotenv";

let directory = process.cwd();
while (true) {
  const envFile = path.join(directory, ".env");
  if (existsSync(envFile)) {
    config({ path: envFile });
    break;
  }
  const parent = path.dirname(directory);
  if (parent === directory) break;
  directory = parent;
}

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
