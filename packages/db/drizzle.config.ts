import { defineConfig } from "drizzle-kit";
import { existsSync } from "node:fs";
import path from "node:path";

let directory = process.cwd();
while (true) {
  const envFile = path.join(directory, ".env");
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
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
