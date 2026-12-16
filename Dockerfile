FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm" PATH="/pnpm:$PATH"
RUN corepack enable && corepack prepare pnpm@10.12.1 --activate
WORKDIR /workspace

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

# This target is used for one-off database release commands.
FROM dependencies AS workspace
COPY . .

FROM dependencies AS api-build
COPY . .
RUN pnpm --filter @vallyron/api build \
  && pnpm --filter @vallyron/api --prod deploy --legacy /out/api

FROM node:22-bookworm-slim AS api
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --chown=node:node --from=api-build /out/api/ ./
RUN mkdir -p /data/uploads && chown node:node /data/uploads
USER node
EXPOSE 4000
CMD ["node", "node_modules/tsx/dist/cli.mjs", "dist/src/main.js"]

FROM api AS worker
CMD ["node", "node_modules/tsx/dist/cli.mjs", "dist/src/worker.js"]

FROM dependencies AS web-build
COPY . .
# Build-time placeholders keep credentials out of image layers; runtime env replaces them.
ENV BETTER_AUTH_SECRET=build-only-placeholder-not-for-runtime \
    DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    NEXT_STANDALONE=1
RUN pnpm --filter @vallyron/web build

FROM node:22-bookworm-slim AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /workspace
COPY --chown=node:node --from=web-build /workspace/apps/web/.next/standalone/ ./
COPY --chown=node:node --from=web-build /workspace/apps/web/.next/static ./apps/web/.next/static
COPY --chown=node:node --from=web-build /workspace/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
