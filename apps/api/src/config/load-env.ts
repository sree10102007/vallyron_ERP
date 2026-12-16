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
