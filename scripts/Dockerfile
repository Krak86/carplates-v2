# Ingest image (scheduled jobs). Build context = repo root:  docker build -f scripts/Dockerfile .
# Runs one-shot `tsx src/run-job.ts <job>` commands started by host cron (infra/vps/run-ingest.sh); no long-running process.
FROM node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
# Debian security fixes the pinned base does not have yet (libpam, libzstd). Drop the upgrade once the base digest carries them.
# `unzip`: the `nhtsa-odi` and `ca-recalls` jobs stream their ZIPs through it (scripts/src/mot-zip.ts).
RUN apt-get update && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/* \
  && corepack enable
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY packages/ai/package.json packages/ai/
COPY scripts/package.json scripts/
# Full install, not --prod: tsx runs the TypeScript sources directly.
# onnxruntime-node (via @huggingface/transformers) ships win32/darwin binaries; the VPS containerd fails to lchown
# win32/x64/dxcompiler.dll when extracting the layer. Delete them in the same RUN so they never land in a layer.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @carplates/scripts... \
  && find node_modules/.pnpm -type d -path '*/onnxruntime-node/bin/napi-v6/*' \( -name win32 -o -name darwin \) -prune -exec rm -rf {} +

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY packages/ai packages/ai
COPY scripts scripts
# `ai-index` reads the MOT group names (`mot.group.*`) from the web dictionaries (scripts/src/ai-sources.ts `readGroupNames`).
COPY apps/web/src/i18n/ua.json apps/web/src/i18n/ru.json apps/web/src/i18n/en.json apps/web/src/i18n/
# `raion-stats` loads the map's raion shapes into geo.raion (scripts/src/raion-load.ts).
COPY apps/web/public/ukraine-alarm-raions.geojson apps/web/public/
RUN pnpm --filter @carplates/shared --filter @carplates/db --filter @carplates/ai build

# CKAN ZIP cache + the backed-up archive are bind mounts owned by the host's deploy user (compose runs the container as that uid).
RUN mkdir -p /archive scripts/.data && chmod 777 /archive scripts/.data
ENV NODE_ENV=production PATH=/repo/scripts/node_modules/.bin:$PATH HOME=/tmp
WORKDIR /repo/scripts
# Runtime is plain `tsx`; npm and the corepack pnpm cache (used only by the build above) just add trivy findings (undici, brace-expansion).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /root/.cache/node/corepack /pnpm/store
USER node
CMD ["tsx", "src/run-job.ts"]
