# API image. Build context = repo root:  docker build -f apps/api/Dockerfile .
# Serves /api, per-plate <meta> and the SPA from WEB_DIST_DIR (bind-mounted by compose, not baked in).
FROM node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/ai/package.json packages/ai/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY scripts/package.json scripts/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @carplates/api...

COPY tsconfig.base.json ./
COPY packages/ai packages/ai
# Semantic search embeds queries locally (multilingual-e5-small, q8, ~120 MB): bake the weights in now, because the running container is
# read_only with no Hugging Face access (the api sets localOnly). Before the app sources so a code change does not download them again.
RUN pnpm --filter @carplates/ai build   && cd packages/ai   && node --input-type=module -e "import { embed } from './dist/index.js'; await embed(['warm up'], 'passage', { cacheDir: '/models' })" \
  && node --input-type=module -e "import { embed } from './dist/index.js'; await embed(['warm up'], 'passage', { cacheDir: '/models', localOnly: true })"
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY apps/api apps/api
RUN pnpm --filter @carplates/shared --filter @carplates/db --filter @carplates/ai build && pnpm --filter @carplates/api build
# Plain `cp -r` (not -a) turns pnpm's hardlinks into real files: hardlinked layer entries made containerd fail to extract the image.
RUN pnpm --filter @carplates/api deploy --prod --legacy /deployed \
  && cp -r apps/api/dist /deployed/dist \
  && cp -r /deployed /out && rm -rf /deployed

FROM node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production PORT=3000
# Pull Debian security fixes the pinned base does not have yet (libpam, libzstd). Drop once the base digest carries them.
# npm/npx/corepack are not used at runtime (CMD and HEALTHCHECK are plain node); their bundled deps only add trivy findings.
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
WORKDIR /app
COPY --from=build --chown=node:node /out ./
COPY --from=build --chown=node:node /models /app/models
ENV AI_MODEL_CACHE_DIR=/app/models
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/main.js"]
