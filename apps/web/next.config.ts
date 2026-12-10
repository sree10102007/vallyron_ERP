import type { NextConfig } from "next";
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
