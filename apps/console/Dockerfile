# Next console image. Build context = repo root:  docker build -f apps/console/Dockerfile .
# Next "standalone" output (server.js + the traced node_modules only). No env var and no secret is needed at build time:
# every value is read at request time (src/lib/env.ts).
FROM node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/console/package.json apps/console/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @carplates/console...

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/console apps/console
RUN pnpm --filter @carplates/shared build && pnpm --filter @carplates/console build

FROM node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3200 NEXT_TELEMETRY_DISABLED=1
# Pull Debian security fixes the pinned base does not have yet. npm/npx/corepack are not used at runtime (CMD and HEALTHCHECK are plain node).
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
WORKDIR /app
# The tracing root is the repo root (next.config.ts), so the output mirrors the repo: server.js sits in apps/console.
COPY --from=build --chown=node:node /repo/apps/console/.next/standalone ./
# server.js does not copy the static assets itself. This app has no public/ directory.
COPY --from=build --chown=node:node /repo/apps/console/.next/static apps/console/.next/static
USER node
EXPOSE 3200
# /sign-in renders without a session and without any env var.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/sign-in').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "apps/console/server.js"]
