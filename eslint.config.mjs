import { createRequire } from "node:module";
import { dirname } from "node:path";

const require = createRequire(import.meta.url);
const eslintRequire = createRequire(process.argv[1]);
const { FlatCompat } = eslintRequire("@eslint/eslintrc");
const nextConfigDirectory = dirname(require.resolve("eslint-config-next"));
const compat = new FlatCompat({
  baseDirectory: process.cwd(),
  resolvePluginsRelativeTo: dirname(nextConfigDirectory),
});

export default [
  ...compat.extends("next/core-web-vitals"),
  {
    ignores: ["**/.next/**", "**/dist/**", "**/node_modules/**", "**/migrations/**"],
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  {
    files: ["apps/api/**/*.ts"],
    rules: { "@next/next/no-assign-module-variable": "off" },
  },
];
