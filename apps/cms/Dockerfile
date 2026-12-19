# CMS image (Strapi 5). Build context = apps/cms (own npm lockfile, outside the pnpm workspace):
#   docker build -t carsua-cms:dev apps/cms
# Runs `strapi start` (production mode: content types are the files in src/api, not editable in the admin UI).
FROM node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,id=npm-cms,target=/root/.npm npm ci
COPY tsconfig.json ./
COPY config config
COPY database database
COPY public public
COPY src src
COPY favicon.png ./
RUN npm run build && npm prune --omit=dev

FROM node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production HOST=0.0.0.0 PORT=1337 STRAPI_TELEMETRY_DISABLED=true STRAPI_DISABLE_UPDATE_NOTIFICATION=true
# Pull Debian security fixes the pinned base does not have yet. npm/npx/corepack are not used at runtime (CMD and HEALTHCHECK are plain node).
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
WORKDIR /app
COPY --from=build --chown=node:node /app ./
# Strapi writes caches under .tmp and (local upload provider only) public/uploads: prod mounts tmpfs here (read_only root).
RUN mkdir -p .tmp public/uploads && chown node:node .tmp public/uploads
USER node
EXPOSE 1337
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/_health').then(r=>process.exit(r.status<400?0:1),()=>process.exit(1))"
CMD ["node", "node_modules/@strapi/strapi/bin/strapi.js", "start"]
