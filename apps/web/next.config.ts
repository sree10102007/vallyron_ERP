import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import path from "node:path";
import { config as loadDotEnv } from "dotenv";

const rootEnv = path.resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) loadDotEnv({ path: rootEnv });

const nextConfig: NextConfig = {
  transpilePackages: ["@vallyron/shared", "@vallyron/db"],
  webpack(config) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
    };
    return config;
  },
};
export default nextConfig;
