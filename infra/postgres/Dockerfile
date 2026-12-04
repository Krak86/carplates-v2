# Official Postgres + the PGDG pgvector package (docs/ai-chat-plan.md section 1). The base is the official image, so every Postgres
# patch arrives by bumping the digest below; pgvector comes from the signed PGDG apt repo the base image already trusts.
# Bump both together: base tag + digest (also keep the `18` in the package name = the Postgres major) and the pgvector version
# (`docker run --rm --entrypoint sh <base> -c 'apt-get update -qq && apt-cache policy postgresql-18-pgvector'`).
# Same data dir layout as the plain image, so a volume moves between the two without a dump.
FROM postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-18-pgvector=0.8.7-2.pgdg13+1 \
 && rm -rf /var/lib/apt/lists/*
