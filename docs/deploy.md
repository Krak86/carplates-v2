# Deploying to the VPS

Status (2026-10-27): **first real deploy done** on a Contabo Cloud VPS 6 behind Cloudflare (Full strict + origin certificate): bootstrap, `deploy-api`,
`deploy-alpr`, `deploy-web`, a verified `pg_restore` of the real DB (row counts equal local) and a live `https://carsua.app` (healthz, sitemap,
robots, plate API all 200; HTTP/3 advertised). The runbook below is corrected from that run; the problems found are in `docs/plan-done.md`
"First VPS deploy". R2 backups work (nightly + full verified 2026-10-27). UptimeRobot on `/healthz` is up (2026-10-28). `ingest` cron live since 2026-10-28 (step 8). **Not yet done:** the rest of the security gate (§7, partly checked 2026-10-28), the healthchecks.io checks for the ingest jobs.
Deploy scripts run via `ssh vps bash -s < script`, so bash reads the script from stdin: every `docker` call in them that could attach stdin needs
`</dev/null`, or it swallows the rest of the script and bash exits 0 early (this made `deploy-api` report success without starting the api).

This file is the single VPS reference: sizing/provider/DNS, architecture, runbook, secrets, backups, and the HTTP/2-3 + compression notes (last
section). Task checklists and the rate-limit policy stay in [PLAN.md "Phase 4"](../PLAN.md); the pre-deploy security gate is
[security-checklist.md](security-checklist.md); recurring jobs are [SCHEDULE.md](SCHEDULE.md).

## Sizing and provider (checked 2026-10-13, prices ex-VAT/promo, verify at purchase)

The database is **23 GB** as of 2026-10-13 (`registrations` 14 GB / 24.7M rows + the `current_registration` matview 8.9 GB; everything else
< 0.5 GB), growing ~110 MB/year (monthly delta ingest, not a full re-ingest). Containers: Postgres, `api` (also serves the web), Caddy, `alpr`,
and later a monthly `ingest-cron` that holds an exclusive lock on `registrations` for minutes. **Traffic is expected to be low** (indexed point
lookups, edge-cacheable), so **disk is the binding constraint, not CPU/RAM**.

| Resource | Start (low traffic) | Comfortable | Why                                                                                                                                                                                                                         |
| -------- | ------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CPU      | 2 vCPU              | 4 vCPU      | Lookups are light; `ingest-cron` is I/O-bound. Go to 4 only if metrics show API latency during ingest                                                                                                                       |
| RAM      | 8 GB                | 8–16 GB     | Hot path is `current_registration` + indexes (~9 GB on disk); a small working set stays cached with 8 GB. 4 GB works but cold lookups hit disk and the ingest index rebuild is slow                                         |
| Disk     | 160 GB NVMe         | 160–200 GB  | 23 GB DB + ~9 GB temp during matview refresh/index rebuild + WAL during ingest + 2–3 `pg_dump -Fc` backups (~5–8 GB each) + source ZIPs (~1.2 GB) + images/logs ≈ 60–70 GB peak. 80 GB is too tight; **40 GB does not fit** |
| Network  | default             | default     | Point lookups; bandwidth isn't the bottleneck                                                                                                                                                                               |

Resize CPU/RAM later from observed load. Keep backups off-box (or on a separate volume) so they don't compete with PGDATA for space.

- **Contabo Cloud VPS 6** (6 vCPU / 12 GB / 200 GB SSD _or_ 100 GB NVMe, $10.80/mo incl. VAT, the price at the time of payment) — current pick. EU
  (Germany). The price may change on renewal; shared/noisy disk, so **off-box backups are mandatory**, not Contabo snapshots alone.
- Hetzner (4 vCPU / 8 GB + attached volume, ~€12–20/mo, NVMe) — the more reliable fallback.
- Ukrainian host kVPS90 (4 vCPU / 8 GB / 90 GB SSD, ~1618 UAH/mo yearly) — only if UAH payment / UA hosting is required; ~5× the price, 100 GB cap.

**Static IP + DNS (required):** a **static public IPv4** (and IPv6 if offered); never a NAT/shared/ephemeral address. `carsua.app` is registered at
**Squarespace** but DNS moves to **Cloudflare** (nameservers changed at Squarespace; steps in "Where to get what"): `A @ → IPv4`, `AAAA @ → IPv6`,
`CNAME www → carsua.app`, keep MX/TXT, drop old Squarespace-site `A`/`CNAME`. Use a low TTL (300 s) before cutover, raise it after. Set the
provider's **reverse DNS (PTR)** to `carsua.app`. Without Cloudflare, Caddy would get its Let's Encrypt cert once DNS resolves to the box.

## How it fits together

```
Internet → Cloudflare (TLS #1, h3, Brotli, edge cache, WAF) → VPS :443 → Caddy (TLS #2) → api-blue | api-green (Nest + Drizzle + pg Pool, also serves the SPA)
                                                                                           ├→ postgres (direct, no PgBouncer)   ├→ alpr
                                                                                           └→ redis (throttler counters, internal)
```

Two separate TLS connections: browser to Cloudflare (Universal edge cert, Let's Encrypt, auto-renewed) and Cloudflare to Caddy (Cloudflare Origin CA cert,
expires 2041, Full strict). Only Caddy publishes ports; the VPS firewall currently accepts 80/443 from any source, so the origin is not yet locked to
Cloudflare. Details, the open hardening steps and the PgBouncer/Redis decisions: [origin-hardening-plan.md](origin-hardening-plan.md).

One branch (`main`), one entry workflow, `deploy.yml` ("Deploy"), which decides **which components changed** and runs the component workflows below
in a fixed order (+ a manual "Run workflow" button on it: `components`, `sync_only`, `image_tag`). The component workflows are reusable
(`workflow_call`, no triggers of their own) and run twice, with `phase: build` and then `phase: deploy`.

### Deploy order

```
changes -> ci (once) -> build api | ingest | alpr | web (parallel) -> deploy api -> ingest -> alpr -> web
```

- **All builds before any deploy.** CI runs once; every changed image / the web bundle is built first. A failed build (or CI) means nothing reaches the VPS.
- **Dependency order, stop at the first failure.** The api goes first (it applies the migrations the ingest jobs rely on), the web goes last (a new SPA never goes
  live in front of an api that failed to deploy). Each deploy job lists every earlier job in `needs`, so one failure skips all later ones; a component that did not change is skipped without blocking the chain.
- **Run summaries.** Build, e2e (`integration`), the api "Blue/green switch" (smoke result, live colour), ZAP, `verify-release` and `security-images` write a summary on the GitHub run page; `deploy.yml` itself has no overall one.
- **Each step is atomic on its own** (api blue/green, web symlink swap, ingest crontab install); the chain as a whole is **forward-only**: there is no automatic rollback of
  the steps that already succeeded. That is safe only because releases stay backward compatible: migrations expand/contract, API changes additive, and the api already serves old web builds (open tabs, PWA).
- **What counts as changed.** `auto` (push, or manual `auto`) diffs against the last **successful push** run of `deploy.yml`, not against the previous commit, so
  components a failed or replaced run never shipped are picked up by the next run. No successful run yet, or the commit is gone: everything is deployed. The path lists
  are the old per-workflow filters and live in `infra/ci/detect-changes.sh` (run by the `changes` job of `deploy.yml`; editing a `deploy-<component>.yml` redeploys that component, editing `deploy.yml` redeploys all).
- **One production deploy at a time**: concurrency group `deploy-production` (a newer push replaces a queued run; the next run's diff covers it).
- **Manual runs**: `components` = `auto` / `all` / `api` / `web` / `ingest` / `alpr`; `image_tag` = api rollback (see "Rollback"); `sync_only` = first-setup api step.
  After a run with failed jobs, "Re-run failed jobs" continues the same chain; a fresh `auto` run redeploys the components that did not finish.
- **Reading the run graph.** Every component workflow holds both a `build` and a `deploy` job, and `phase` picks one, so each called workflow draws two boxes: the one that
  ran and a `⊘` (skipped) one. `build-<x> / build` and `deploy-<x> / deploy` are the real ones; `deploy-<x> / build` and `build-<x> / deploy` are always skipped.
- **Permissions gotcha.** A caller job must grant every permission any nested job asks for, even a job its `if:` skips (`packages: write` for the `build` jobs), or the whole run
  fails at startup with "nested job ... is requesting 'packages: write', but is only allowed 'packages: none'". That is why the `deploy-*` callers in `deploy.yml` also carry it.
- **Environment approvals: off (2026-12-13).** The `production` environment has no required reviewers (solo admin; one prompt per deploy job, up to four per run, was too much). The PR checks gate `main` and the branch limit stays. To re-enable: Settings → Environments → production → Required reviewers.
- **Quality and Security** (`quality.yml`, `security.yml`) run on the same push in parallel and do **not** gate the deploy; the PR checks (required status checks in the `main` ruleset) are the gate.
  `ci.yml` has no `push` trigger: it runs on PRs and again inside `deploy.yml` on the merged result.

| Workflow          | Triggers on                                                                 | Does                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deploy-web.yml`  | `apps/web/**`, `packages/shared/**`                                         | CI → fetch the git-ignored ZAKON font → build with `VITE_*` vars → rsync to `releases/<sha>` → keep old hashed assets → atomic symlink swap → purge Cloudflare entry files. **No api restart.**                                                                                                                                                                                                                                                               |
| `deploy-api.yml`  | `apps/api/**`, `packages/shared/**`, `packages/db/**`, `infra/**`, lockfile | CI → image to GHCR → sync compose/Caddyfile → write env files from secrets → migrate → start idle colour → wait healthy → smoke (plate API + SPA meta, inside the container) → stop old colour → reload Caddy → check → purge the Cloudflare `/robots.txt` + `/sitemap.xml` (exact URLs) and the `/og/` cards (best-effort; prefix purge may need a paid plan) → ping IndexNow with the sitemap URLs (best-effort; key in `apps/api/src/spa/seo/indexnow.ts`) |
| `deploy-alpr.yml` | `services/alpr/**`                                                          | image to GHCR → roll the container → wait healthy                                                                                                                                                                                                                                                                                                                                                                                                             |

The alpr image build (GitHub runner, needs network) runs `python -m tools.fetch_car_models`: every non-committed model file is downloaded and sha256-checked against `services/alpr/car_models.lock.json`, so a changed upstream asset or a moved package URL fails the build instead of shipping unverified weights. The VPS container itself never downloads anything (`alpr_net` has no internet, `HOME=/opt/alpr-home` is baked in). See `features-reference.md` "Model files, one pinned fetch".

Shared deploy plumbing, so a fix lands in one place (all code, no manual GitHub/VPS setup):

- `.github/actions/`: `ssh-setup` (`ssh vps`), `build-image` (GHCR build + push, outputs `owner`), `cf-purge` (Cloudflare purge by `files` / `prefixes`, skips when unconfigured).
- `infra/ci/`: runner-side scripts (`lib.sh` with `emit` / `push_env`, `detect-changes.sh`, `sync-env.sh` = the `deploy-api` env-file step, `health-check.sh` + `indexnow.sh` = its advisory post-deploy steps, `osv-gate.mjs`; CI containers: `start-postgres.sh`, `start-redis.sh`, `vector-test.sh`, sourcing `retry.sh` with `retry` / `pull_image`). **Docker Hub in CI:** the `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` secrets must be **repository** secrets (the `production` environment copies are invisible to CI jobs; a missing or wrong token gives `401 incorrect username or password`, and the retries then trigger `429 too many failed login attempts`). The login step is `continue-on-error`, so a bad token only shows in the later pulls. `start-postgres.sh` builds `FROM public.ecr.aws/docker/library/...` (same digest, temp Dockerfile) and `start-redis.sh` pulls the ECR mirror; `pull_image` falls back to Docker Hub, then to an anonymous pull after `docker logout`. The `build-image` action takes optional `dockerhub-username` / `dockerhub-token` inputs (composite actions cannot read secrets; the deploy workflows pass them) and logs in to Docker Hub **before** `setup-buildx`, which pulls `moby/buildkit` anonymously otherwise (deploy #77 failed on that 429; fix = `gh run rerun --failed`). Health probe path is `/healthz`, not `/api/health`. **Rule: a workflow `run:` stays inline up to ~15 lines of plain glue; anything longer, with branching / functions / heredocs, or reused, is a script here, called as `bash infra/ci/<name>.sh` with inputs passed through the step's `env:` block** (editable with shell highlighting, runnable locally, linted by the `shellcheck` step in `ci.yml`). And `infra/vps/lib.sh` and `infra/vps/lib.sh` (VPS side: `set_env`, `wait_healthy`; rsynced to `/opt/carsua/compose/` by each deploy before the script sourcing it runs).
- The VPS steps are scripts piped into `ssh vps bash -s`: `deploy-api.sh`, `deploy-web.sh`, `deploy-ingest.sh`, `deploy-alpr.sh`. A new deploy script sources `lib.sh` by absolute path and adds it to its workflow's `paths`.

A change in `packages/shared` triggers web **and** api in parallel. New API fields are additive (`.nullable().optional()`), so either order is
safe; if you ever make a breaking contract change, run the api deploy first, wait, then the web one.

**Migration rule (blue/green):** the old api keeps running on the new schema for a few seconds, so a migration must be backward compatible —
add columns/tables first, deploy, drop/rename in a _later_ release.

## What users see during a deploy

- **Web deploy:** nothing. One atomic symlink swap; open tabs still load old lazy chunks (assets are carried over); PWA users get the existing
  "Update & see what's new" bar. The api re-reads `index.html` by mtime (`spa.controller.ts`), no restart.
- **API deploy:** nothing. The new colour is healthy before the old one stops; Caddy health-checks both upstreams every 2 s and retries for up to 15 s.
- **API really down** (crash, planned maintenance): Caddy answers instead. Pages get `infra/maintenance.html` (ua/ru/en, reloads itself when
  `/healthz` is OK, status 503 + `Retry-After`); `/api/*` gets `503 {"status":"maintenance","retryAfter":30}`. The web app turns that into a
  `MaintenanceError`, retries (≤5 s apart, ~2 min), and shows a "server is updating" banner (`MaintenanceBanner`) until a query succeeds.
- **Planned maintenance:** `ssh deploy@vps touch /opt/carsua/compose/flags/MAINTENANCE` (remove to end). `/healthz` stays reachable.

## Folder layout on the VPS (`/opt/carsua`)

```
compose/   docker-compose.prod.yml, Caddyfile, maintenance.html, backup.sh, vector.yaml, loki.yaml, .env (image tags), flags/MAINTENANCE   ← CI copies on every api deploy
env/       api.env, alpr.env, postgres.env, redis.conf, backup.env (mode 600, written by CI) · logs-archive.env (B2 key for `backup.sh logs`, created by hand, mode 600, never in CI) · certs/origin.pem + origin.key (Cloudflare origin cert) + cf-aop.pem (client cert Cloudflare presents, Authenticated Origin Pulls)
web/       releases/<git-sha>/ (5 kept) and `current` → the live release (a symlink the api container serves from /web/current)
pgdata/    Postgres data (the ~23 GB DB)        redisdata/  Redis AOF (a few MB; created by lib.sh, owned by deploy)        backups/  staging for dumps before upload        archive/  data.gov.ua source ZIPs        lokidata/  Loki chunks (14 days)        logs/  Vector daily `*.ndjson.gz`, uploaded to B2 by `backup.sh logs`, local copies deleted after 3 days
```

ingest-cache/ (= `scripts/.cache` in the ingest container) holds the embedder weights (~120 MB, downloaded on the first `run-ingest.sh ai-index`). It is a bind mount because the image directory is not writable by the deploy uid (EACCES); `run-ingest.sh` / `deploy-ingest.sh` / `bootstrap.sh` create it. Expendable: deleting it only re-downloads the weights.

### Disk usage and image cleanup (checked 2026-11-21)

Disk is 193 GB. On 2026-11-21 it was 82% full: **131.7 GB of Docker images** (259 images, only 5 in use), 23 GB Postgres, 3.3 GB under `/opt/carsua` (archive 1.2 GB, web releases 1.1 GB, ingest-data 1.2 GB), logs and journal under 40 MB, Docker volumes 0.5 GB. Nothing else is temp data.

- **Cause:** every deploy pulls a new sha-tagged `carsua-*` image; the old `docker image prune -f` only removes untagged layers, so the tagged ones piled up.
- **Fix:** `prune_images [KEEP]` in `infra/vps/lib.sh`, called at the end of `deploy-api.sh`, `deploy-ingest.sh` and `deploy-alpr.sh` (after the new version is healthy). It keeps the 3 newest tags per `ghcr.io/*/carsua-*` repository and anything a container still uses (`docker rmi` refuses in-use images, so the idle blue/green colour's image, the rollback target, always stays). `postgres` and `caddy` are never touched. Do not switch to `docker image prune -a`: the ingest container runs with `run --rm`, so its image is unused between cron runs and would be deleted.
- **New or rebuilt VPS:** nothing to set up by hand, the pruning ships with the deploy scripts. Do not use `docker image prune -a` / `docker system prune -a` as a disk fix, and keep the `reference=ghcr.io/*/carsua-*` filter in `prune_images` in step with the registry owner / image names. Disk sizing: DB + about 10 GB of images + about 3.3 GB `/opt/carsua` + room for a `full` dump.
- **One-off cleanup on the VPS** (the same logic by hand): `docker image ls --filter 'reference=ghcr.io/*/carsua-*' --format '{{.Repository}}:{{.Tag}}' | awk -F: '++n[$1] > 3' | xargs -r docker rmi`.
- **Check the disk:** `df -h /`, `docker system df`, `du -xh --max-depth=2 /opt/carsua | sort -rh | head`. The admin Server tab shows the same used figure (reload the page; the history chart adds one point per minute).
  **Live view: `btop`** (installed by `bootstrap.sh`, on the live host since 2026-12-15; run it as `deploy` over SSH): CPU per core, memory, disks, network and processes; `f` filters (`postgres`, `node`), `e` tree view, `q` quits. Per-container figures: `docker stats`.
- **Postgres:** no scheduled `VACUUM`; autovacuum is enough. Dead tuples are about 7% of `registry.registrations` (1.8M of ~25M, under the 20% autovacuum threshold). Do not run `VACUUM FULL` or `REINDEX` without a reason: it locks the table for a long time and needs free space of about the table size. Check `n_dead_tup` in `pg_stat_user_tables` after a monthly ingest.

## Where to get what

**Contabo** — order _Cloud VPS 6_, EU (Germany), image **Ubuntu 24.04**, "No Data Protection" (backups go to R2). The order form only asks for a root
password (generate one; it is used once, for `scp`/`ssh` of `bootstrap.sh`, and the script then disables password login). Create the keys locally
(`ssh-keygen -t ed25519 -C carsua-admin`, and a passphrase-less `-C carsua-ci -f ~/.ssh/carsua-ci`); their `.pub` lines go into the bootstrap
command. In PowerShell/cmd quote the remote command with double quotes outside and single quotes around the keys. Contabo emails "Your login data" with the **IPv4/IPv6** and root; the same is in my.contabo.com → _Your services_ →
_VPS_. There also: _Reverse DNS management_ (set PTR to `carsua.app`), _Snapshots_ (take one before risky changes — not a backup).

**Cloudflare** (free) — dash.cloudflare.com → _Add a domain_ `carsua.app` (Free). Check the imported records (keep MX/TXT, drop old Squarespace site
A/CNAME), add `A @ → IPv4`, `AAAA @ → IPv6`, `CNAME www → carsua.app`, all **proxied**. Copy the two nameservers into Squarespace → Domains →
carsua.app → DNS → _Use custom nameservers_ (minutes to 24 h). Then: SSL/TLS **Full (strict)** · SSL/TLS → Origin Server → _Create certificate_
(→ `CF_ORIGIN_CERT`/`CF_ORIGIN_KEY`) · Speed → HTTP/3 on · Always Use HTTPS · Security → Bots → Bot Fight Mode · WAF → one rate-limit rule on
`/api/plate*` + `/api/vin*`. **Zone ID**: domain Overview, right column. **Token**: My Profile → API Tokens → Create → Custom → _Zone · Cache
Purge · Purge_, this zone only. **R2**: R2 → enable (free tier) → bucket `carsua-backups` → _Manage R2 API tokens_ → Object Read & Write on that
bucket → access key, secret, endpoint `https://<account-id>.r2.cloudflarestorage.com`.

**healthchecks.io** (free, 20 checks) — sign up → _Add Check_ `backup` (period 1 day, grace 2 h) → copy the ping URL (`https://hc-ping.com/<uuid>`)
→ secret `HC_PING_BACKUP`; add email/Telegram under _Integrations_. `backup.sh` pings `/start`, success and `/fail`. One check per future cron job.
It only notices _missing_ pings; for "site is down" add **UptimeRobot** (free, 5 min) on `https://carsua.app/healthz`.

**GitHub** (public repo) — Settings → Environments → New `production` → deployment branches: `main` only (required reviewers are off since 2026-12-13, see "Environment approvals") → add the
secrets/variables below. After the first image push, set the `carsua-api`, `carsua-alpr` and `carsua-ingest` packages to **Public** (Package settings; `carsua-ingest`
confirmed public 2026-11-16) so the VPS pulls without a login. Images are public, so keep secrets out of every layer (env files are written to the VPS at deploy time, never baked in). Settings → Actions → "Require approval for all outside collaborators" (public repo; fork PRs never get secrets anyway).

## Secrets and variables (Environment `production`)

How they reach the VPS: **CI pushes them, compose only reads files.** `deploy-api` ("Write env files and origin certificate") builds temp files on the runner and
sends them over SSH (`umask 077`, `.new` then `mv`) to `/opt/carsua/env/`: `api.env` (api-blue/green), `postgres.env`, `redis.conf`, `alpr.env`, `backup.env` (read by `backup.sh`, not Docker),
`certs/origin.pem|key` (Caddy); `deploy-ingest` writes `ingest.env`; `compose/.env` holds `GH_OWNER` + image tags (no secrets). Changing a secret in GitHub does nothing
until the matching workflow is re-run. A new api env var needs the `env:` block + `emit` list in `deploy-api.yml` **and** `apps/api/src/env.ts`.
Inspect on the VPS without printing values: `ls -la /opt/carsua/env /opt/carsua/env/certs`; names only `for f in /opt/carsua/env/*.env /opt/carsua/compose/.env; do echo "== $f"; cut -d= -f1 "$f"; done`;
one var set? `grep -c '^AUTH_SECRET=.' /opt/carsua/env/api.env`; what the container sees `docker compose exec api-blue env | cut -d= -f1 | sort`. Never `cat` the files.

| Secrets                                                                                                                                                                                                                                                                                                                                                                                                            | Notes                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VPS_HOST`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`                                                                                                                                                                                                                                                                                                                                                                       | CI-only ed25519 key (public half → `CI_PUBKEY` in bootstrap); `ssh-keyscan -t ed25519 <ip>`                                                                                                                                                                                                                                                                                                                                        |
| `POSTGRES_PASSWORD`                                                                                                                                                                                                                                                                                                                                                                                                | `openssl rand -hex 24` (hex: it goes into a URL). Only read by Postgres on first init — see DB. The api builds `DATABASE_URL` from it and refuses to boot in production if it is missing or the dev default `carplates:carplates@`                                                                                                                                                                                                 |
| `REDIS_PASSWORD`                                                                                                                                                                                                                                                                                                                                                                                                   | `openssl rand -hex 24` (hex: it goes into `REDIS_URL`). **Required**: "Deploy API" fails without it. Written as `requirepass` to `env/redis.conf` (mounted into Redis) and as `REDIS_URL=redis://:<pw>@redis:6379` into `api.env`. Rotating: change the secret, run "Deploy API", then `docker compose up -d --force-recreate redis` (the api reconnects with the new URL at its next deploy; until then it throttles per process) |
| `AUTH_SECRET`                                                                                                                                                                                                                                                                                                                                                                                                      | `openssl rand -base64 48`                                                                                                                                                                                                                                                                                                                                                                                                          |
| `CF_ORIGIN_CERT`, `CF_ORIGIN_KEY`, `CF_AOP_CERT` (public client cert, trust pool for Authenticated Origin Pulls; required while the Caddyfile has `client_auth`), `CF_API_TOKEN`, `CF_ZONE_ID`, `CF_ANALYTICS_TOKEN`                                                                                                                                                                                               | cert pair for Caddy; token + zone for the web cache purge (skipped if unset); `CF_ANALYTICS_TOKEN` is a separate read-only token (Zone > Analytics > Read) for the admin Cloudflare card, mapped to `CLOUDFLARE_API_TOKEN` (zone reuses `CF_ZONE_ID`)                                                                                                                                                                              |
| `RESEND_API_KEY` or `SMTP_URL`                                                                                                                                                                                                                                                                                                                                                                                     | prod refuses `MAIL_TRANSPORT=log`                                                                                                                                                                                                                                                                                                                                                                                                  |
| `CONTACT_TO`                                                                                                                                                                                                                                                                                                                                                                                                       | private inbox for `/contact` form messages (an environment **secret**, not a variable: the workflow reads `secrets.CONTACT_TO`, a variable arrives empty); unset = falls back to `MAIL_REPLY_TO`, which must be a mailbox that receives mail (Resend only sends), else messages sit at "Delivery Delayed"; with neither the form is disabled                                                                                       |
| `ALPR_API_KEY`                                                                                                                                                                                                                                                                                                                                                                                                     | `openssl rand -hex 24`. Shared secret: the api sends it as `x-alpr-key`, the alpr container (`env/alpr.env`) rejects calls without it. Unset = the ALPR container refuses to start (and the api refuses to boot in production). Rollout: deploy api first (writes both env files), then ALPR (recreate picks up the key)                                                                                                           |
| `TELEGRAM_BOT_TOKEN`, `TURNSTILE_SECRET_KEY`, `PLATE_RECOGNIZER_CLOUD_TOKEN`, `PIXABAY_API_KEY`, `CARAPIS_API_KEY` (market listings, 100 requests/day free; unset = block off), `ALARM_API_KEY` (Ukraine Alarm air-raid alerts, `/api/alarms` answers 503 without it; optional `ALARM_BASE_URL`, `ALARM_POLL_SECONDS` default 40, min 30; upstream limit 2 requests/min), `POSTHOG_PERSONAL_API_KEY`, `SENTRY_DSN` | optional; unset = feature off                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GEMINI_API_KEY` (secret; the AI chat, Google AI Studio free tier), `GEMINI_CHAT_MODEL` (variable, default `gemini-3.5-flash-lite`), `AI_DAILY_BUDGET` (variable, Gemini calls per America/Los_Angeles day, default 400; the free tier allows 500)                                                                                                                                                                 | optional; no key = `/api/chat/status` says `disabled` and `POST /api/chat` answers 503. `AI_CHAT_FAKE` is dev only and wins over the key outside production                                                                                                                                                                                                                                                                        |
| `HC_PING_NEWS`, `HC_PING_SOCIAL`, `HC_PING_WANTED`, `HC_PING_WANTED_PLATES`, `HC_PING_AUCTIONS`, `HC_PING_PROZORRO_AUCTIONS`, `HC_PING_AUCTION_PROCEEDINGS`, `HC_PING_PLATES`, `HC_PING_DTP_PATROL`, `HC_PING_DTP_HAZARDS`, `HC_PING_RDW_RECALLS`, `HC_PING_CA_RECALLS`                                                                                                                                            | optional healthchecks.io ping URLs, one per cron job, read by `deploy-ingest.yml` into `/opt/carsua/env/ingest.env`; unset = that job is not monitored                                                                                                                                                                                                                                                                             |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `HC_PING_BACKUP`                                                                                                                                                                                                                                                                                                                                        | backups                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `SHARES_R2_ACCESS_KEY_ID`, `SHARES_R2_SECRET_ACCESS_KEY`                                                                                                                                                                                                                                                                                                                                                           | shared photo links: an R2 API token scoped to the `carsua-shares` bucket only (Object Read & Write). The endpoint is the existing `R2_ENDPOINT` secret (same account). Unset = `POST /api/shares` answers 503 (see "Shared photo links")                                                                                                                                                                                           |

| Variables (public once deployed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VPS_USER` (= `deploy`), `PUBLIC_SITE_URL` (`https://carsua.app`), `MAIL_TRANSPORT`, `MAIL_FROM`, `MAIL_REPLY_TO`, `MAIL_FROM_NEWS` (digest sender, optional; its domain must be verified in Resend, else 403 `domain is not verified`), `DIGEST_ENABLED` (`true` = monthly digest on, off by default; on in production since 2026-10-28), `MAIL_QUEUE` (`true` = sign-in codes, notices and contact mail go through the BullMQ queue, see "Mail queue"; off by default), `GOOGLE_CLIENT_ID`, `TELEGRAM_BOT_USERNAME`, `TURNSTILE_SITE_KEY`                                                                                                                                                                                                                                 |
| `AGE_RECIPIENT` (public `age1…` key; `BACKUP_BUCKET` is the other backup variable)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | optional; `deploy-api.yml` writes it into `backup.env` on every api deploy, so never add it by hand. Unset = plaintext dumps + a warning from `backup.sh` |
| `PLATE_RECOGNIZER_CLOUD_ENABLED`, `RIA_CHECK_ENABLED` (AUTO.RIA plate fallback, off by default), `MARKET_UA_ENABLED` (kill switch for the Auto.ria rows delivered by CarAPIS; on unless `false`), `MARKET_SHOW_BUDGET` (public "requests left" line; on unless `false`), `PHOTO_VEHICLE_CHECK` (photo-vs-registry "looks different" hint; off unless `true`; needs a deploy-api run, it is synced by `infra/ci/sync-env.sh`), `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST` (code default EU `https://eu.posthog.com`; **production is US: set `https://us.posthog.com`**, not the ingest host `us.i.posthog.com`, else the admin Statistics tab shows HTTP 403), `SENTRY_ORG_SLUG`, `ENABLE_TELEMETRY`, `BACKUP_BUCKET`, `SHARES_R2_BUCKET` (optional, default `carsua-shares`) |
| Web build, **repository variables** (Settings → Secrets and variables → Actions → Variables → Repository variables, not the Environment): `VITE_API_BASE` (leave empty), `VITE_DISQUS_SHORT_NAME`, `VITE_ENABLE_TELEMETRY`, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `VITE_SENTRY_DSN`, `VITE_GOOGLE_MAPS_EMBED_KEY`                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

**Environment vs repository scope (the `VITE_*` gotcha, 2026-12-04).** An Environment's secrets/variables reach only jobs that declare `environment: production`, and those jobs
are the only ones that see them (they used to wait for a required reviewer, now off). The `deploy-*` jobs declare it; the `build-*` jobs deliberately do not, so a variable read by
a build job must be a **repository** variable. The web build is the only build job that reads any (`VITE_*`, public once bundled anyway); the api/ingest/alpr builds use only
the built-in `GITHUB_TOKEN`. Symptom of getting it wrong: the build succeeds but the values are empty (Vite inlines `''`, dead-code-removes the branch), e.g. `/discuss` shows
"Comments aren't available right now", no PostHog/Sentry. This happened after `ca50c88c` split build from deploy (2026-11-28) with the `VITE_*` still Environment-scoped. Check the
live bundle: `curl -s https://carsua.app/assets/DiscussRoute-<hash>.js | grep -c discuss.load` is `0` when the shortname was empty. Fix: set them as repository variables and re-run
**Deploy** with `components: web` (a changed variable does nothing until the web is rebuilt). Never put a real secret in a repository variable or secret just to make a build job see it.

`VITE_*` values are bundled into public JS — restrict `VITE_GOOGLE_MAPS_EMBED_KEY` to the `carsua.app` referrer in Google Cloud. Also set
`https://carsua.app` as an authorised origin for the Google client, and Telegram `/setdomain carsua.app`. `NODE_ENV`, `TRUST_PROXY`,
`WEB_DIST_DIR`, `ALPR_LOCAL_URL` are fixed in the compose file; `GIT_SHA` is set per deploy. `AI_MODEL_CACHE_DIR` (`/app/models`, the embedder weights baked into the api image) is a Dockerfile `ENV`: no secret, nothing to set.

**Racer multiplayer** needs no new env or secret: it reuses `REDIS_URL` (lobby, rooms, pub/sub, `race:*` keys; without it the lobby lives in one process's memory) and the `/api/race/ws` WebSocket passes Caddy (`reverse_proxy`) and Cloudflare unchanged. The optional `RACE_*` limits (`apps/api/src/env.ts`, list in `docs/features-reference.md` "Test-drive racer") are deliberately not in `deploy-api.yml`; add one there only to change a limit. Caddy's `lb_policy first` sends every socket to the live colour, so two colours hold sockets only for the few seconds of a switch.

`LOKI_URL` (`http://loki:3100`) is fixed in `deploy-api.yml` (a `printf` into `api.env`, like `REDIS_URL`; no secret or variable). Loki and Vector are started by `deploy-api.sh` (`up -d loki vector`) from `vector.yaml` / `loki.yaml`, rsynced next to the compose file. `backup.sh logs` runs from `/etc/cron.d/carsua-backup` at 03:50 (bootstrap.sh; re-run it, or add the line by hand, on an existing VPS). Logs archive setup: bucket `carsua-logs` on Backblaze B2 (private, SSE-B2, 90-day lifecycle rule), an application key limited to that bucket with only `writeFiles` + `listBuckets`, then `/opt/carsua/env/logs-archive.env` (`RCLONE_CONFIG_B2_TYPE=b2`, `RCLONE_CONFIG_B2_ACCOUNT`, `RCLONE_CONFIG_B2_KEY`, `LOGS_BUCKET=carsua-logs`, optional `HC_PING_LOGS`). Details: `docs/features-reference.md` "Admin logs".

Env vars the api reads that `deploy-api.yml` does **not** pass (so production uses the default; to change one, add it to the `env:` block of
`deploy-api.yml` and to this page): `PORT`, `ENABLE_SWAGGER`, `WIKI_IMAGE_SOURCE`, `ACCOUNT_DELETION_GRACE_DAYS`, `SESSION_TTL_DAYS`,
`SENTRY_TRACES_SAMPLE_RATE`, `PLATE_RECOGNIZER_CLOUD_URL` / `PLATE_RECOGNIZER_MONTHLY_BUDGET`, `NHTSA_*_BASE_URL`, `PIXABAY_BASE_URL`,
`RIA_CHECK_BASE_URL`. The full list with defaults is the "Environment reference" in
the [README](../README.md). The `production` Environment as set up 2026-11-02 holds exactly the names above (secrets: `ALPR_API_KEY` … `VPS_SSH_KEY`;
variables: `BACKUP_BUCKET` … `VPS_USER`); `VITE_API_BASE` is optional and not set. The six `VITE_*` values (all but `VITE_API_BASE`) are **repository** variables since 2026-12-04 (see "Environment vs repository scope"). `VITE_GOOGLE_MAPS_EMBED_KEY` is a key restricted to the Maps Embed API and the `carsua.app` referrers; without it the keyless embed is used.

## First-time setup (in this order)

1. **Bootstrap** — `scp infra/vps/bootstrap.sh root@<ip>:` then `ssh root@<ip> 'DEPLOY_PUBKEY="…" CI_PUBKEY="…" bash bootstrap.sh'`. Creates `deploy`,
   locks SSH (key-only, no root), ufw (22 and 443 tcp only), fail2ban (1 h ban, escalating, 3 tries), btop, Docker, 4 GB swap, `/opt/carsua`, nightly backup cron. **Open a second terminal
   and `ssh deploy@<ip>` before closing the root session.**
2. **Cloudflare + GitHub** — as above (DNS can propagate while you continue).
3. **Images + files** — run `deploy-api` with **`sync_only` ticked** first: it builds the api image, copies compose/Caddyfile, writes
   the env files and cert, and starts **only Postgres** (empty). It does _not_ migrate or start the api. Then run `deploy-alpr` (its deploy step
   needs the compose file that `deploy-api` delivers; run first it fails with `COMPOSE_FILE ... no such file`). Set both `carsua-*` packages to
   Public before `deploy-alpr`. Merge to `main` with `[skip ci]`, otherwise the push starts `deploy-api` without `sync_only` on an empty DB.
4. **Copy the whole local database** (all schemas and tables; not an ingest):
   - Locally: `SELECT count(*) FROM registry.registrations` — expect ~24.7M (real data).
   - Dump inside the container, then copy it out (**never `> carsua.dump` in PowerShell: it re-encodes the binary and corrupts it**; in Git Bash
     write the container path as `//tmp/carsua.dump` or it is rewritten to a Windows path):
     `docker exec carplates-v2-postgres-1 pg_dump -Fc -Z 6 -U carplates -f //tmp/carsua.dump carplates`, then
     `docker cp carplates-v2-postgres-1://tmp/carsua.dump C:/tmp/carsua.dump` (may create `carsua.dumpcarsua.dump`: rename it). Verified 2026-10-27:
     **1.28 GB** for 24.7M rows (14.3 GB tables incl. indexes + 8.9 GB matview on disk; the dump holds compressed rows only, and **indexes and the
     matviews are rebuilt on restore**, which is why the restore is slow, not the data load).
   - `scp C:\tmp\carsua.dump deploy@<ip>:/opt/carsua/backups/` (1.28 GB took 43 s; check the byte size on the VPS matches).
   - On the VPS (`cd /opt/carsua/compose`, `export COMPOSE_FILE=docker-compose.prod.yml`; **re-export in every new SSH session**, otherwise
     `docker compose` fails with "no configuration file provided" and any `|| echo finished` fallback lies). `pg_restore -j` cannot read stdin and
     `/opt/carsua/backups` is not mounted in the container, so copy the file in and detach the job so a dropped SSH session does not kill it:
     `docker compose cp /opt/carsua/backups/carsua.dump postgres:/tmp/carsua.dump`, then
     `nohup docker compose exec -T postgres pg_restore -j 4 --no-owner -U carplates -d carplates --verbose /tmp/carsua.dump > /opt/carsua/backups/restore.log 2>&1 &`.
     Done when no `pg_restore` process is left **and** no `REFRESH MATERIALIZED VIEW` is active (`pg_stat_activity`); the last step is the
     `current_registration` refresh (~45+ min on the Contabo disk). No `ALTER ROLE` needed: `pg_dump` carries no roles, so the server role keeps the
     `POSTGRES_PASSWORD` secret. Then `docker compose exec postgres psql -U carplates -d carplates -c "VACUUM (ANALYZE)"`, remove
     `/tmp/carsua.dump` in the container, and compare `count(*)` of `registrations`, `current_registration` and `app.users` with local. Measured
     2026-10-27: 24721694 / 16723888 / 2 on both sides; restore log had 0 errors; VPS DB is 21 GB vs 23 GB local (no bloat).
   - Faster/no-rebuild alternative: stop local Postgres and copy the `pgdata` volume (~23 GB, same 18.6 image) into `/opt/carsua/pgdata`.
5. **Run `deploy-api` normally** (migrator is a no-op on the restored DB), then `deploy-web`. Check `https://carsua.app/healthz`, a plate, a VIN, camera recognize.
6. **Backups** — `ssh deploy@<ip> bash /opt/carsua/compose/backup.sh nightly` once by hand; confirm the object in R2; do a restore test into a scratch container.
7. **Origin lockdown (once, after the site works through Cloudflare and AOP is on):** as root (`deploy` has no sudo: Contabo VNC console, or
   `docker run --rm -it --privileged --pid=host alpine nsenter -t 1 -m -u -n -i bash`) run `bash /opt/carsua/compose/cf-firewall.sh enable`. It applies the
   Cloudflare-only rules, installs the boot unit and the daily range refresh, self-checks and sets the flag; nothing else to do by hand. Then from your PC
   `curl -skv --max-time 10 --resolve carsua.app:443:<VPS-IP> https://carsua.app/` must **time out** and the site must still load. Reboot once and
   check `journalctl -u cf-firewall.service -b`. Undo: `rm /opt/carsua/env/cf-firewall.enabled; bash /opt/carsua/compose/cf-firewall.sh remove`.
8. Pre-deploy gate: [security-checklist.md §7](security-checklist.md); submit `sitemap.xml`.

## Rollback

Migrations are backward compatible (blue/green rule), so the previous image runs against the current schema.

- **API, by tag (no revert commit, no CI, no build):** GitHub Actions → "Deploy" → Run workflow, set `image_tag` to the full 40-character commit SHA of the
  last good deploy (the sha-tagged image is in `ghcr.io/<owner>/carsua-api`; `git log` or an earlier "Deploy" run shows it). Only the api is switched (`components` is ignored). It rewrites the env files
  (`GIT_SHA` = that tag), runs the normal blue/green switch with that image, and purges the Cloudflare cache. A bad tag fails the pull and the live colour keeps serving.
  Afterwards the live commit differs from `main`: fix forward, or run the workflow again with an empty `image_tag` to redeploy `main`.
  Compose files and the Caddyfile still come from the commit you run it on (`main`), only the image is old.
- **API, by hand on the VPS:** the idle colour usually still holds the previous image (`docker compose ps -a`), but `deploy-api.sh <sha>` is the safe path:
  `ssh deploy@vps 'bash -s -- <sha>' < infra/vps/deploy-api.sh` (needs `lib.sh` in `/opt/carsua/compose/`).
- **Web:** `cd /opt/carsua/web && ln -sfn releases/<id> current.tmp && mv -T current.tmp current` (atomic; the 5 newest releases are kept, `ls -t releases`).
  The api re-reads `index.html` by mtime, no restart.
- **Image tags:** `docker-compose.prod.yml` has no `latest` fallback (`${API_TAG_BLUE:?…}`); `lib.sh` seeds a never-deployed tag with the placeholder `unset`.
  `caddy` is pinned to an exact `2.x.y` (PLAN.md "Version pins"); bump it deliberately.
- **Stop window:** api containers get `stop_grace_period: 30s` (Fastify `requestTimeout` is 60 s for 4 MB uploads, Docker's default is 10 s).
- **Logs:** in production the api writes one JSON object per line (`{"level":"log","context":…,"message":…}`): `docker compose logs api-<colour> | jq -c 'select(.level=="error")'`.

### Whole-chain atomicity (proposals, 2026-11-29, nothing built)

Today each component deploys atomically on its own, but the chain does not: if `deploy-alpr` fails after `deploy-api` succeeded, the api stays on the new version and the
web stays on the old one (see "Deploy order"). There is no staging VPS and one Postgres, so a fully atomic deploy is not possible; these are the options, cheapest first.

1. **Automatic rollback job (recommended first).** Each `deploy-*.sh` records what it replaces (api: previous colour + image tag; web: previous `releases/<id>`; ingest / alpr: previous image
   tag) in a small state file on the VPS or as a job output. A last job with `if: failure()` restores them: flip the api back to the old colour, `ln -sfn` + `mv -T` the web `current`, retag ingest / alpr.
   Restores code only, not data (see 3). Small change, covers most of the risk.
2. **Two-phase deploy (prepare, then commit).** _Prepare_ starts everything new beside the old and checks health without touching live traffic (new api colour + migrations, new ingest / alpr containers,
   web release unpacked but not linked). _Commit_ is a short last step that flips traffic (Caddy upstream, web symlink). A failure in prepare leaves production untouched. Needs each `deploy-*.sh` split
   into prepare / commit and a side-by-side mode for ingest and alpr, so it is the larger change.
3. **The database is the hard limit.** Migrations cannot be undone safely once data changes, so 1 and 2 restore code only. Keep migrations expand/contract (backward compatible) so the previous
   image runs against the new schema; a destructive migration has no rollback (see "Recovery cases").
4. **Not worth it for atomicity:** a staging VPS. It catches problems earlier but does not make the production deploy atomic.

## Mail queue (BullMQ on the shared Redis, 2026-11-22)

- **What:** with repo variable `MAIL_QUEUE=true` (needs `REDIS_URL`, so the Redis above), email sign-in codes, notices (new sign-in, email changed, deletion scheduled) and contact mail are enqueued and sent by a BullMQ worker **inside the api process** (no new container). The monthly digest always sends directly (its own claim/retry in `digest_sends`).
- **Keys:** `mq:mail:*` (never `thr:`), own ioredis connections (`carsua-api-mail-producer|worker`), same `noeviction` + AOF instance, so queued jobs survive a Redis restart.
- **Retry:** 5 attempts, exponential backoff from 5 s. Completed jobs are dropped after 1 h; failed jobs are kept 7 days (max 1000) because they hold the rendered mail. Blue/green overlap is safe: BullMQ locks a job to one worker. A deploy waits for the in-flight send (`stop_grace_period` 30 s).
- **Redis down = direct send.** If the enqueue fails or takes over 2 s, the api sends inline exactly as before (one `Mail queue:` WARN a minute), so auth codes are never lost. A job already queued waits in Redis until it is back.
- **Look:** admin-only `GET /api/admin/mail-queue` (counts and the last 20 failures, recipient masked), or `docker compose exec redis sh -c 'REDISCLI_AUTH="$(sed -n 's/^requirepass //p' /etc/redis/redis.conf)" redis-cli --scan --pattern "mq:mail:*" | head'`. A final failure logs an ERROR `Mail job ... giving up`.
- **Turn off:** set `MAIL_QUEUE=false`, run "Deploy API". Jobs still queued stay in Redis and are not sent; drain first (counts at 0) or accept the loss.

## If an "After deploy" check fails or something is missing (Redis, mail queue, Twelve-Factor)

Always start with `cd /opt/carsua/compose && . ./lib.sh` (the leading dot sources it into your shell). It seeds missing tags and `REDIS_UID` in `.env`, creates `../redisdata`, and is what makes `docker compose` find its files. Without it: `no configuration file provided: not found` (fallback: `docker compose -f docker-compose.prod.yml ...`).

| Symptom                                              | Cause and fix                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no configuration file provided: not found`          | Wrong directory or `lib.sh` not sourced: run the line above.                                                                                                                                                                                                                                                                                                                                                                       |
| `redis` is missing from `docker compose ps`          | "Deploy API" has not run since Redis was added, or it failed early (`REDIS_PASSWORD` secret missing). Run it again; or `docker compose up -d redis` after `lib.sh`.                                                                                                                                                                                                                                                                |
| `redis` restarting or `unhealthy`                    | `docker compose logs redis --tail 30`. `Permission denied` on `/data`: `ls -ld /opt/carsua/redisdata` must be owned by `deploy` and `grep REDIS_UID .env` set (`. ./lib.sh` fixes both for a new directory; an existing root-owned one needs `sudo chown -R deploy: /opt/carsua/redisdata`). `NOAUTH` / `WRONGPASS`: `env/redis.env` differs from `api.env`; run "Deploy API", then `docker compose up -d --force-recreate redis`. |
| `ss -tln                                             | grep 6379` prints a line                                                                                                                                                                                                                                                                                                                                                                                                           | A `ports:` entry exists for redis: remove it from `docker-compose.prod.yml` (internal only), redeploy.                                                                                                   |
| No `thr:*` keys                                      | The api has no `REDIS_URL` (`docker compose exec api-<colour> printenv REDIS_URL`; redeploy) or it cannot reach Redis (`docker compose logs api-<colour>                                                                                                                                                                                                                                                                           | grep -i redis`).                                                                                                                                                                                         |
| `Redis unavailable` WARN keeps repeating             | Redis is stopped or the password changed: `docker compose ps redis`, `docker compose start redis`, check the password as above. The api keeps working meanwhile.                                                                                                                                                                                                                                                                   |
| No `mq:mail:*` keys after a code was requested       | `MAIL_QUEUE` did not reach the api: `docker compose exec api-<colour> printenv MAIL_QUEUE` must print `true` (set the repo or `production` environment variable, run "Deploy API"). Empty = the mail went out directly, which is harmless.                                                                                                                                                                                         |
| `/api/admin/mail-queue` shows `enabled: false`       | Same cause as above (`MAIL_QUEUE` off or `REDIS_URL` unset). 503: Redis is down. 401/403: not signed in as admin.                                                                                                                                                                                                                                                                                                                  |
| Jobs stay `waiting` or `failed` grows                | Worker not running or the provider rejects the mail: `docker compose logs api-<colour>                                                                                                                                                                                                                                                                                                                                             | grep -i "mail"` (`giving up`lines name the provider error; wrong`RESEND_API_KEY` / unverified domain). Fix the cause; failed jobs are kept 7 days and are not retried by themselves: request a new code. |
| Mail queue misbehaves in production                  | Set `MAIL_QUEUE=false`, run "Deploy API": every mail is sent inline again (drain first, see "Mail queue").                                                                                                                                                                                                                                                                                                                         |
| `.env` shows a tag as `unset`                        | That service has not been deployed since the tag pins were added: run its deploy workflow. Starting it with `unset` fails on purpose.                                                                                                                                                                                                                                                                                              |
| `StopTimeout` is not `30`                            | The container predates the change; the next deploy of that colour sets it (the old colour is recreated on its next deploy).                                                                                                                                                                                                                                                                                                        |
| Logs are not JSON                                    | The api container is still the old image: deploy the current commit.                                                                                                                                                                                                                                                                                                                                                               |
| Rollback drill: `image_tag` not found                | Use a full SHA that exists in GHCR (`docker images                                                                                                                                                                                                                                                                                                                                                                                 | grep carsua-api`, or the "Deploy API" run history); finish with a run with an empty `image_tag`.                                                                                                         |
| CSP header missing on `curl -sI https://carsua.app/` | Check Caddy (`docker compose exec caddy caddy version` must be 2.11.9, `docker compose logs caddy --tail 30`) and that the Cloudflare cache was purged.                                                                                                                                                                                                                                                                            |

## Redis (throttler counters, 2026-11-22)

Shared per-IP rate-limit counters for `/api/*` (`apps/api/src/common/throttle-storage.ts`), so a restart does not reset them and `api-blue` / `api-green` count together during a deploy. Later also the base of the BullMQ queue (`docs/microservices-plan.md`; not built).

- **Service:** `redis:8.12.2-alpine`, internal network only (no `ports`, `ss -tln | grep 6379` must print nothing), `requirepass` in the mounted `env/redis.conf` (not on the command line, not in the container env; an old `env/redis.env` can be deleted), `--appendonly yes --appendfsync everysec`, `--maxmemory 256mb --maxmemory-policy noeviction` (a cache needs `allkeys-lru`: use a second instance, never this one), data in `/opt/carsua/redisdata`, runs as the deploy uid (`REDIS_UID` in `compose/.env`). `deploy-api.sh` starts it with Postgres and waits for health (warns only). It is not part of the blue/green switch: it keeps running across api deploys.
- **When Redis is down the api keeps serving.** Throttling fails open into per-process memory (the old behaviour), logs one `Redis unavailable` WARN a minute, and recovers by itself (ioredis reconnects). Look: `docker compose logs api-blue --tail 50 | grep -i redis`. Never make it fail closed.
- **Without `REDIS_URL`** (dev, tests, CI) the api uses Nest's in-memory store. Dev can try the real one: `docker compose -f infra/docker-compose.yml up -d redis` and `REDIS_URL=redis://localhost:6379` in `apps/api/.env`.
- **Inspect:** `docker compose exec redis sh -c 'REDISCLI_AUTH="$(sed -n 's/^requirepass //p' /etc/redis/redis.conf)" redis-cli --scan --pattern "thr:*" | head'` (counters), `... redis-cli info memory | grep used_memory_human`, `docker stats --no-stream redis`.
- **Reset one blocked client / all counters** (safe: they only rebuild): `... redis-cli del thr:<key>` / `... redis-cli --scan --pattern 'thr:*' | xargs -r redis-cli del`. Not part of the backups: nothing in it needs restoring.
- **Not moved:** `contact/contact-limiter.ts` (one message per sender per cooldown) stays in memory by design; see `docs/plan-done.md` "Redis throttler store".
- **Upgrading Redis:** bump the exact tag in `docker-compose.prod.yml` and PLAN.md "Version pins", run "Deploy API"; `up -d` recreates the container and the AOF is reloaded.

## Backups (free, only what cannot be rebuilt)

Every backup type in one place. Restores: "Restore from R2" below (A-D). Dumps are encrypted with `age` (key: "Encrypted, immutable dumps"), so **restoring a dump needs the private key**; archive ZIPs and logs need no key.

| Type                                                 | What                                                                                                                                                                            | Where (bucket / prefix)                                         | Encrypted               | Lock / retention                                                                         | Restore                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `nightly` 03:30                                      | `app.*` (users, sessions, settings…) + `registry.wanted_vehicles`, `wanted_plates`, `news_items`, `social_posts`, `owner_posts`, `missed_lookups`, `ingested_resources` (KB-MB) | R2 `carsua-backups`, `nightly/*.dump.age`                       | yes (age)               | R2 lock 14 d; script deletes older ones once unlocked                                    | **A**, or **B** step 2                              |
| `full` after each monthly ingest (manual)            | whole DB **minus `app`** (so account data lives at most 14 days, in the nightlies)                                                                                              | R2 `full/*.dump.age`                                            | yes (age)               | R2 lock 35 d; keeps the newest 2                                                         | **B**                                               |
| `archive`                                            | data.gov.ua source ZIPs from `/opt/carsua/archive` (~1.2 GB)                                                                                                                    | R2 `archive/`                                                   | no (public open data)   | none; mirror, nothing deleted                                                            | **C**                                               |
| `logs` 03:50                                         | Vector log archives `YYYY-MM-DD.ndjson.gz` (plates and IPs already masked), not today's file                                                                                    | **Backblaze B2** bucket `LOGS_BUCKET` (from `logs-archive.env`) | no (plain gzip, masked) | B2 key is **write-only** (no list, no delete); retention = whatever B2 lifecycle you set | **D** (needs a separate read key)                   |
| Scraped tables (wiki, RDW, MOT, safety, VehiclesDB…) | none                                                                                                                                                                            | none                                                            | n/a                     | rebuilt from the committed seed CSVs                                                     | re-import the seeds                                 |
| `carsua-shares` photos, `deleted/<uuid>` ledger      | temporary / ledger only                                                                                                                                                         | R2 `carsua-shares`                                              | no                      | 8 d lifecycle (shares), 15 d (ledger)                                                    | not restored; ledger is read by the deletion replay |

Dumps uploaded before 2026-11-29 are plaintext `*.dump` and unlocked; they age out of `nightly/` by 2026-12-13 and need no decryption.

## Shared photo links (bucket `carsua-shares`)

Signed-in users can share a photo-search result as a private, expiring link (docs/plan-done.md "Shareable photo-search links"). The API blurs faces (ALPR container `/anonymize`), stores one 1600 px JPEG (max 600 KB) in a **private** R2 bucket and serves it itself (`GET /api/shares/:token/image`, no presigned URLs). Fixed 7-day expiry (`SHARE_TTL_DAYS`), 3 active shares per user, new shares are refused ("sharing is temporarily unavailable") once the active rows hold ~8 GB (`SHARE_STORAGE_CAP_BYTES`, so the 10 GB free tier is never left). The API deletes expired rows + objects daily (job inside the api container, also on every start); the bucket lifecycle rule is only the backstop. Deleting an account removes its shares at once. Shared photos are **not** part of `backup.sh`; the `app.shared_photos` rows (token hashes, plate, 0-1 boxes) are, via `app.*`, for the 14 days the nightly dumps are kept.

**Manual steps (nothing here is created by CI):**

1. **Bucket** - Cloudflare dashboard → R2 → Create bucket `carsua-shares` (same account as the backup bucket, private: leave "Public access" and custom domains off).
2. **Lifecycle rule** - bucket → Settings → Object lifecycle rules → Add: delete objects **8 days** after upload (prefix empty or `shares/`).
3. **API token** - R2 → Manage API tokens → Create: permission **Object Read & Write**, specify bucket **carsua-shares only**. Copy the Access Key ID and Secret Access Key (shown once).
4. **GitHub** (Environment `production`) - secrets `SHARES_R2_ACCESS_KEY_ID` and `SHARES_R2_SECRET_ACCESS_KEY`. `R2_ENDPOINT` (`https://<account>.r2.cloudflarestorage.com`) is reused; add the variable `SHARES_R2_BUCKET` only if the bucket has another name.
5. **ALPR image** - run `deploy-alpr` so the container has `POST /anonymize` (and the committed YuNet model). Without it the API's share call to `/anonymize` fails (502). Run it **before** `deploy-api` goes live with the secrets, or sharing answers 502 until the image is there.
6. **Deploy the api** (`deploy-api`): the migration `0088_shared_photos.sql` only adds a table, so blue/green is safe. Check afterwards: `curl -i https://carsua.app/api/shares/AAAAAAAAAAAAAAAAAAAAAA` → `410` with `x-robots-tag: noindex` and `referrer-policy: no-referrer`.
   **Create answers 503 `SHARING_UNAVAILABLE`** = one of `SHARES_R2_ACCESS_KEY_ID`, `SHARES_R2_SECRET_ACCESS_KEY` (both GitHub secrets, the secret key is shown only once when the token is created: lose it and you must make a new token) or `R2_ENDPOINT` is missing in the container. They reach it only through a `deploy-api` run, so re-run it after adding secrets; `docker exec <api> env | grep -E '^(SHARES_R2|ALPR_LOCAL_URL)' | cut -d= -f1` lists the names. 502 = the ALPR image has no `/anonymize` (run `deploy-alpr`).
   **Link preview check** (a messenger showing the generic site card instead of the photo): run both as a crawler would, `curl -sA "TelegramBot" "https://carsua.app/<PLATE>?p=<token>" | grep -E "og:image|cache-control"` and `curl -sI "https://carsua.app/api/shares/<token>/image"`. The page must answer `cache-control: no-store` with `og:image` = `/api/shares/<token>/image` and `og:image:width/height`, and `cf-cache-status` must not be `HIT` for the page; no Cache Rule may match `/<plate>` HTML or ignore the `?p=` query string (the rules above only cover `/api/stats`, `/api/vdb/stats` and `/cars`). The image answers 200 `image/jpeg`; a 429 or 410 there makes the messenger drop the photo. Messengers cache a preview per URL, so a link first pasted before the share existed keeps its old card: create a new share.
   **Privacy note (blur editor, migration `0091_shared_photos_original.sql`, additive so blue/green is safe):** while the Share dialog is open the **unblurred** upload is also stored as `shares/<id>.orig` in the same private bucket so the editor can restore or re-blur from it. It is deleted on confirm, cancel, close, share delete, expiry and account deletion; `SharesCleanupService.sweepOriginals()` removes any left behind after 60 minutes (every 15 min), and the 8-day lifecycle rule (step 2, keep the `shares/` prefix covered) is the last backstop. The Privacy page says so. Check: `SELECT count(*) FROM app.shared_photos WHERE original_key IS NOT NULL AND created_at < now() - interval '1 hour'` should be 0.
7. **Takedown (admin, SQL)**: `UPDATE app.shared_photos SET revoked_at = now() WHERE id = '…'` - the link answers 410 at once and the daily job deletes the object.

Sharing is off (503) until all of `SHARES_R2_ENDPOINT`, `SHARES_R2_ACCESS_KEY_ID`, `SHARES_R2_SECRET_ACCESS_KEY` and `ALPR_LOCAL_URL` are set. Shared photos count toward the same 10 GB free tier as the backups.

R2 free tier = 10 GB (no egress fees). ZIPs + one full dump may exceed it — if so, keep one full dump or rely on ZIPs + re-ingest. Contabo
snapshots are an extra, not the backup. `pg_dump` caveat (verified): `--schema` is ignored once `-t` is used, so the script lists `-t 'app.*'`.

### Encrypted, immutable dumps (wiki step 20)

`nightly` and `full` dumps are encrypted with `age` when `AGE_RECIPIENT` is in `backup.env`. One-time: on a trusted machine `age-keygen -o carsua-backup.key`, put the **public** key (`age1…`) in the GitHub variable `AGE_RECIPIENT` (`deploy-api.yml` writes it into `backup.env`; a hand edit is overwritten by the next api deploy), then re-run the api deploy, keep the **private** file offline (password manager + one offline copy; without it every dump is lost). In the R2 dashboard add bucket lock rules: prefix `nightly/` 14 days, `full/` 35 days. Drill (done 2026-11-29, restored 102031 `registry.wanted_vehicles` rows): download the newest dump from R2, `age -d -i carsua-backup.key -o x.dump x.dump.age` on your own machine (never on the VPS), start a scratch `postgres:18.6`, `CREATE SCHEMA app; CREATE SCHEMA registry;` (the dump has tables only), then `pg_restore --no-owner -d postgres x.dump`; delete the plaintext afterwards. Uploads to a locked prefix log a harmless `NotImplemented` (501) on attempt 1; rclone's retry succeeds.

## Restore from R2

Setup on the VPS (a new server first needs First-time setup steps 1-3: Docker, `deploy-api` with `sync_only`, empty Postgres, `backup.env`):
`cd /opt/carsua/compose && export COMPOSE_FILE=docker-compose.prod.yml; set -a; . /opt/carsua/env/backup.env; set +a`.
Dumps carry no roles; the server role keeps the `POSTGRES_PASSWORD` secret. **Encrypted dumps (`*.dump.age`) must be decrypted first, and the private key stays on your own machine, never on the VPS.** Download the object (R2 dashboard, or `rclone` with the same `R2:` remote), then `age -d -i carsua-backup.key -o restore.dump restore.dump.age` locally. To get it into the server: **A** (no `-j`) can stream it: `age -d -i carsua-backup.key f.dump.age | ssh deploy@<vps> 'cd /opt/carsua/compose && docker compose -f docker-compose.prod.yml exec -T postgres pg_restore --clean --if-exists --no-owner -U carplates -d carplates'` (nothing plaintext lands on the VPS). **B** uses `pg_restore -j 4`, which needs a seekable file: `scp` the decrypted `restore.dump` to `/opt/carsua/backups/`, restore, then `shred -u` / `rm` it. A pre-2026-11-29 plaintext `*.dump` needs no decryption. The commands below show the plaintext path; swap in the decrypted file. Tested 2026-11-29 (local decrypt, scratch `postgres:18.6`, create schemas `app` and `registry` first on a bare container).

**A. Lost or corrupted app data (VPS alive): nightly tables only.** Stop the api (or use maintenance mode) first.

```bash
f=$(rclone lsf R2:carsua-backups/nightly | sort | tail -1)   # any of the last 14 days
rclone copyto "R2:carsua-backups/nightly/$f" /opt/carsua/backups/restore.dump
docker compose cp /opt/carsua/backups/restore.dump postgres:/tmp/restore.dump
docker compose exec -T postgres pg_restore --clean --if-exists --no-owner -U carplates -d carplates /tmp/restore.dump
```

`--clean --if-exists` drops and recreates only those tables; changes since the last 03:30 run are lost. Tested 2026-10-28 on a populated scratch container
(`postgres:18.6`; restore, delete all `app.users` + `app.sessions`, restore again with `--clean --if-exists`): no errors, counts back to 2 users / 5 sessions.

**B. Total loss (new empty server): full first, then nightly on top.**

1. `rclone copyto "R2:carsua-backups/full/$(rclone lsf R2:carsua-backups/full | sort | tail -1)" /opt/carsua/backups/full.dump`, then
   `docker compose cp` it into the container and run, detached:
   `nohup docker compose exec -T postgres pg_restore -j 4 --no-owner -U carplates -d carplates --verbose /tmp/full.dump > /opt/carsua/backups/restore.log 2>&1 &`.
   Over an hour (indexes + `current_registration` refresh ~45 min). Done when no `pg_restore` and no `REFRESH MATERIALIZED VIEW` is active.
2. `VACUUM (ANALYZE)`, then apply the newest nightly as in A (the full dump has no `app.*`; `pg_restore` of the nightly creates those tables).
   **Then run the deletion replay (below) before the api goes live.**
3. `deploy-api` normally, then `deploy-web`; check `/healthz`, a plate, a login.

**Deletion replay (after A or B, api still down):** accounts purged after the dump was taken come back with it. `bash /opt/carsua/compose/restore-replay-deletions.sh` (synced by `deploy-api`): it deletes every id listed as `deleted/<uuid>` in the `carsua-shares` bucket from `app.users` (cascade) and prunes ledger entries older than 14 days. The API writes an entry on every purge (`AccountPurgeService`; no PII, only the UUID). No new secrets: `deploy-api` writes the `LEDGER` rclone remote into `backup.env` from the `SHARES_R2_*` secrets. One-time setup in the R2 dashboard: add a second bucket lifecycle rule: delete `deleted/` objects after 15 days. **Keep the existing 8-day rule scoped to the `shares/` prefix**, or it would also delete ledger entries. The script honours `ENV_FILE` (default `/opt/carsua/env/backup.env`) and `PG_CMD` (default: `psql` in the postgres container), so it can be tried against a scratch container without touching production: `PG_CMD="docker exec -i pgscratch" bash restore-replay-deletions.sh` (tested 2026-11-13, see [privacy-compliance.md](privacy-compliance.md) Step 5).

**C. Source ZIPs (`archive/`).** Only needed to re-ingest the registry (e.g. the full dump is lost or older than the data you need). `rclone copy R2:carsua-backups/archive /opt/carsua/archive` on the VPS (same `backup.env` setup as above), then run the `ingest` jobs as for a normal monthly load. No key needed, not encrypted.

**D. Logs from B2.** Forensics only (Loki keeps the last 14 days live; plates and IPs are masked in the archive). The VPS key in `logs-archive.env` is write-only and cannot list or read, by design (a hacked VPS cannot read or erase old logs). To read them, **on your own machine**: in the Backblaze console create a temporary application key restricted to that bucket with `listFiles` + `readFiles` (+ `listBuckets`), define a `B2:` rclone remote with it (same shape as `logs-archive.env`, never saved on the VPS), then `rclone lsf B2:<LOGS_BUCKET>`, `rclone copy B2:<LOGS_BUCKET> ./logs --include "2026-11-2*.ndjson.gz"` and `zcat ./logs/2026-11-28.ndjson.gz | grep …`. Delete the temporary key when done. Not restored into Loki; there is nothing to "put back".

Registry data lost with the full dumps: re-ingest from `archive/` ZIPs (`backup.sh archive`) or data.gov.ua (`ingest:*`).

### Recovery cases (which section to follow)

Contabo's "Data Protection / Auto Backup" email (2026-11-06) is a generic upsell: the order is deliberately "No Data Protection", R2 is the backup. Auto Backup would only add a faster whole-VPS restore (paid, duplicates R2); enable it only if recovery time starts to matter.

| Case                                                     | Do                                                                                                                                                                               |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bad deploy / bug, data fine                              | Re-run `deploy-api` / `deploy-web` on the last good commit (blue/green, additive migrations). A destructive migration has no rollback: use A or B below                          |
| `app.*` / wanted / news tables lost, VPS alive           | **A** (newest nightly, max 14 days back; loses changes since 03:30)                                                                                                              |
| `registrations` or whole DB corrupted, VPS alive         | **B** steps 1-3 on the same server (api down), then re-run the `ingest` jobs to catch up on anything newer than the full dump                                                    |
| Total loss (disk dead, VPS gone or compromised)          | First-time setup 1-3 (new IP into `VPS_HOST` + DNS A/AAAA), then **B**, `deploy-api`, `deploy-web`, `backup.sh nightly` by hand. Plan 2-3 h                                      |
| Scraped tables lost (wiki, RDW, MOT, safety, VehiclesDB) | No backup: re-import the committed seed CSVs (`scripts/seed-data/`); count `registrations` before any `db:seed`                                                                  |
| Secrets / accounts lost                                  | GitHub secrets are write-only: restore values from the password manager, re-issue the R2 token and the Cloudflare origin cert; SSH key lost → Contabo rescue console / reinstall |
| Cloudflare / DNS issue                                   | Fix in the Cloudflare dashboard (origin cert is re-issuable, DNS points at the VPS IP)                                                                                           |

Not backed up (by design): `carsua-shares` photos and `.orig` blur files (temporary), Contabo snapshots (an extra for risky changes only).
**Known gaps:** the full dump is only as fresh as the last ingest that loaded something; and the secret **values** exist only in GitHub (write-only) and on the VPS,
so keep one copy of each (R2 and Cloudflare tokens, `AUTH_SECRET`, `POSTGRES_PASSWORD`, SSH keys, API keys) in a password manager, else Case "Total loss" cannot
re-create the env files. After each ingest verify `rclone lsf R2:carsua-backups/full` and `…/archive` are non-empty.

## Data insights first load (2026-12-14)

Migrations 0114-0116 ship with the normal `deploy-api`; they only create the tables, so right after the deploy `/api/stats/ownership`, `/api/stats/vin-flags` and `/api/wanted/theft` answer with `asOf: null` / empty lists (`/api/auctions/prices` needs no rollup). `run-ingest.sh theft-stats` only rebuilds `stats_theft`: ownership and VIN flags have no ingest job (a `plates` run rebuilds all three through `DERIVED_REFRESH_SCRIPTS`, the Sunday `theft-stats` cron only theft). First load, as `deploy` (it is the same `docker compose run` that `run-ingest.sh` does; as root it works too, these scripts only write to Postgres), one script at a time because each reads the whole registry:

```bash
cd /opt/carsua/compose && export COMPOSE_FILE=docker-compose.prod.yml
nohup sh -c 'for s in ownership-stats theft-stats vin-flags; do echo "== $s $(date -u +%T)"; docker compose run --rm --no-deps -T --user "$(id -u):$(id -g)" ingest tsx src/$s.ts || { echo "FAILED $s"; exit 1; }; done; echo ALL-DONE' > ~/derived.log 2>&1 &
tail -f ~/derived.log        # == <script> lines, then ALL-DONE or FAILED <script>
```

`run-ingest.sh` has no execute bit: start it with `bash /opt/carsua/compose/run-ingest.sh <job>`. **First attempt 2026-12-14 failed on speed, not on correctness:** `ownership-stats` ran 3 h and logged only `500000 VIN(s) read` (it logs every 10 pages of 50 000 VINs, ~158 pages in all), i.e. 8-16 min per page. Cause: the "own rows by plate with no VIN" join (`r.plate = w.plate AND r.vin IS NULL …`) was planned as a hash join over a `Seq Scan … Filter: vin IS NULL` (12.8M of 24.7M rows) **per page** (locally 9 s per page on a warm cache, minutes per page on the cold VPS disk; `ix_reg_plate` reads never moved). Fixed 2026-12-14 in `scripts/src/ownership-stats.ts`: the page's vehicles are a `MATERIALIZED` CTE `w` and the vin-less rows are reached with `r.plate = ANY (ARRAY(SELECT DISTINCT plate FROM w))`, which turns the scan into an index scan on `ux_reg_dedupe`. Local full run with the fix: 6 min 32 s. **Equivalence checked 2026-12-14:** old and new SQL return identical row sets (md5 of the sorted rows on two 500k-VIN pages). The first old-vs-new `stats_ownership` md5 still differed (19 of 3 325 cells by 1-3 vehicles, net zero) because the fold depended on the row order of same-day ties (different brand/model or `make_year`; 1 023 VINs have such ties), which follows the plan; the script now sorts each vehicle's rows with a total order (`compareOps`), two local runs give the same md5 (`30137cb4885670371a8f986c8253bbd8`, 3 325 rows). The VPS table can differ from that md5 only because its registry differs (local 24 721 694 vs VPS 24 721 695 rows). `theft-stats` (batched `IN` lookups + one fleet aggregate) and `vin-flags` (one aggregate + plate-ordered paging) have no per-page scan. The fix needs `deploy-ingest` (path `scripts/**`) before the VPS can run it; until then the old image still has the slow query. Rule for any new derived script: `EXPLAIN` a page on a table with a million-row `IS NULL` side before trusting a local timing, and never let a per-page query hash or seq-scan the registry. Original estimate (1.5-3 h) was wrong because ix_reg_vin reads included about 3x the rows per VIN. The query is parameterized, so `pg_stat_activity` does not show the position; sample `pg_stat_user_indexes.idx_tup_read` of `ix_reg_vin` twice for a rate. Each script rewrites only its own table in one transaction, so a stopped or failed run leaves the old (empty) table and nothing half-written.

**Second attempt 2026-12-15, worked:** log in `~/derived.log` (`/tmp/derived.log` from the first attempt belongs to another user, the redirect failed with `Permission denied` and nothing started; `tail -f` then replayed the old log, check `docker ps --filter name=ingest-run`). Pace: a page is ~62 s for the `WITH page` statement (CPU-bound, no wait event, load 2.3 on 6 cores, site unaffected); the log line every 10 pages comes late, so measure with `pg_stat_activity` (`now()-query_start` resets per page), not the log or `idx_tup_read` (flushed only at statement end). Verified with `infra/vps/spot-check-insights.sql` (psql < file, ~6-10 min on the VPS).

**Migration 0119 (`vin_patterns`, 2026-12-15):** only creates the table, so `/api/vin/:vin` just has no `vinPattern` until it is filled. Right after the deploy run `tsx src/vin-patterns.ts` once in the ingest image, the same `docker compose run --rm --no-deps -T ingest tsx src/<script>.ts` way as the loop above (it is not a named `run-ingest.sh` job); it is fast (~20 s locally) and afterwards runs with `db:refresh-derived` (so after every registry ingest).

**After ALL-DONE:** (1) `curl -s https://carsua.app/api/stats/ownership | head -c 300` has an `asOf`; (2) purge the cached empty answers in Cloudflare (custom purge: `/api/wanted/theft?make=toyota&model=camry`, `/api/stats/ownership`, `/api/stats/vin-flags`; the `/api/stats/` prefix rule keeps an empty answer up to 6 h, `/api/wanted/theft` 5 min); (3) verify MISS then HIT on `/api/wanted/theft?make=toyota&model=camry` (`/api/auctions/prices` was verified 2026-12-14); (4) spot-check 3 models per rollup against raw SQL; (5) browser: flagged VIN chip, `/wanted`, `/stats` Ownership + Origin, `/auctions`, `/cars/toyota/camry`.

**Plan B if it fails or is too slow** (nothing user-facing breaks meanwhile: the API answers empty and the new panels show their empty state; migrations are additive, so rolling the code back is not needed):

1. **`FAILED <script>`:** read the lines above it. Scripts are independent and idempotent, rerun just that one (`docker compose run … ingest tsx src/<script>.ts`). `catalog_alias` must exist (`catalog-build.ts` ran with the last registry ingest); if ownership or theft came out empty, run `tsx src/catalog-build.ts` first.
2. **Killed (OOM) or Postgres IO starved the site:** `docker stop <container>` is safe (read-only until the final transaction); `dmesg | grep -i oom`; lower `PAGE_VINS` in `scripts/src/ownership-stats.ts` and redeploy `deploy-ingest`; run it in the quiet hours (after the 04:xx cron jobs).
3. **Still too slow:** copy the small tables from the local DB (same registry, 24 721 694 vs 24 721 695 rows): local `pg_dump --data-only -t registry.stats_ownership -t registry.vin_flags -t registry.stats_vin_flags` (`docker exec carplates-v2-postgres-1 sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" …'`), `scp` the dump, then on the VPS in ONE transaction `TRUNCATE` those three tables and load the dump. Do not copy `stats_theft` (it depends on the wanted-list snapshot; that script is short, run it natively). The "as of" date then reflects the local run.
4. **Give up for now:** leave the tables empty; the next `plates` ingest rebuilds all three through `refreshDerived`. Record it here and in PLAN.md.

## Load testing

`pnpm load-test` (`scripts/src/load-test.ts`) ramps concurrent cold `GET /api/plate/:plate` lookups in steps (5, 20, 50, 100 users, 60 s each) and stops at the first stage over p95 1 s or 1% 5xx.
Never aim it at `https://carsua.app`: Cloudflare WAF (30/10 s) and the Nest throttle (100/min) answer 429 first and it counts as real traffic.

1. Plates: `pnpm load-test --sample 5000 --out plates.txt` (needs `DATABASE_URL`; block-samples `current_registration`).
2. Target the origin: a restored copy locally (or `ssh -L 3000:<api container ip>:3000 vps`). The per-IP throttle answers 429, so start the **local** api with `THROTTLE_DISABLED=true` (ignored when `NODE_ENV=production`, so it cannot loosen the VPS; for a VPS run you would need a staging deploy).
3. Run off-peak while watching `docker stats` (api limit 1 GB), `iostat` and `pg_stat_activity`: `pnpm load-test --plates plates.txt`.

**On the VPS itself** (no tunnel; the SSH tunnel from a home PC adds 100-250 ms and caps throughput, so it measures the tunnel):

1. Bundle on your PC: `node_modules/.pnpm/esbuild@<ver>/node_modules/esbuild/bin/esbuild scripts/src/load-test.ts --bundle --platform=node --format=esm --target=node24 --external:@carplates/db --external:drizzle-orm --outfile=load-test.mjs`, and `scp` it plus the plates file to the VPS.
2. Throwaway api (same image, `NODE_ENV=development` so `THROTTLE_DISABLED` works, `DIGEST_ENABLED=false` so it cannot mail the digest twice, `--cpus 2 --memory 1g`, no published ports), named `loadtest-api` on `carsua_backend`.
3. Generator: `docker run --rm --network carsua_backend -v "$PWD":/t -w /t node:24-alpine node load-test.mjs --plates plates.txt --base-url http://loadtest-api:3100 --allow-remote`.
4. Clean up: `docker rm -f loadtest-api`, delete the copied files.

**Result (2026-11-01, Contabo Cloud VPS 6, throwaway api on 2 CPUs / 1 GB, 20 000 random real plates, generator on the VPS):** 5 users 49 req/s (p50 64 ms, p95 294 ms), 20 users 63 req/s (p50 254 ms, p95 754 ms), 50 users 61 req/s (p50 748 ms, p95 1960 ms, stopped there), 0 errors, real api container idle (0-2.5 % CPU). So the ceiling for **cold** lookups is **~60 req/s** (~5 M lookups/day); more users only queue. The same 20 000 plates ran at ~660-1090 req/s on a dev PC (warm cache), so the VPS is ~10-15x slower per lookup. Not fully explained; measured pieces:

- `EXPLAIN (ANALYZE, BUFFERS)` of the four lookup queries on the VPS: all index scans (same plans as local, no missing index), ~10 ms execution + ~3 ms planning for a cold plate; the slow ones show `read=` (page reads from disk/OS cache, ~1-2 ms each). `shared_buffers` is 2 GB, box memory use only ~16 %.
- `plate.service.ts` runs 4 queries in sequence per lookup (current row, identity actions, VIN history, worn-plate history); Postgres sat at ~86 % of one core and the api process near one core at ~60 req/s.
- Sentry tracing (`ENABLE_TELEMETRY`) costs ~40 % throughput locally (1010 -> 604 req/s at 20 users): real but not the main cause.
- A tunnel from a home PC adds 100-250 ms per request and caps throughput (it measured the tunnel, 58 req/s at 20 users); always generate the load on the VPS.

Not worth tuning at current traffic (Cloudflare cache + per-IP limits sit in front). If it ever matters: merge the four lookups into fewer round trips, raise `shared_buffers`, CPU-profile the api on the VPS. Prefer a throwaway container or a restored copy to hammering production: an OOM kill takes Postgres down with the api. The ingest cron runs on the same box and skews results while it is active.

## Still open

### Next steps after the first deploy (2026-10-27, in this order)

1. ✅ **R2 backups (done 2026-10-27).** `backup.sh nightly` and `backup.sh full` uploaded to `carsua-backups`; the nightly dump was restored into a scratch
   `postgres:18.6` container (create schemas `app` + `registry` first; 9 app tables, 6 registry tables) and the 1.28 GB full dump passed `pg_restore --list`
   (68 `TABLE DATA`). Gotcha: an object-scoped R2 token cannot check/create buckets, so rclone needs `RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true` (set in `backup.env`
   by `deploy-api`), else uploads fail with 403 AccessDenied. A `501 NotImplemented` on attempt 1 followed by success on attempt 2 is normal. A full dump takes
   ~10 min; run it under `nohup`. Nightly cron confirmed 2026-10-28 (`/etc/cron.d/carsua-backup`, 03:30 server time; dump in R2; healthchecks.io Started + OK).
   Manual `rclone` on the VPS needs `set -a; . /opt/carsua/env/backup.env; set +a` first (no rclone.conf). Never open the ping URL in a browser (counts as a ping).
   `backup.sh archive` works but is a no-op until the first VPS ingest fills `/opt/carsua/archive`; run it and `backup.sh full` after that ingest. Restore path A tested
   on a populated DB 2026-10-28 (see "Restore from R2"). Still to do: delete the old local `C:\tmp\carsua.dump` once comfortable.
2. ✅ **SSH hardening (fixed + verified 2026-10-27).** The check found the problem: sshd takes the first value it reads, `50-cloud-init.conf` (unreadable by
   `deploy`) beat `99-carsua.conf`, and password login was on. Renamed the drop-in to `00-carsua.conf` (`bootstrap.sh` now writes that name) and reloaded sshd;
   `ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password deploy@<ip>` is now refused with no password prompt. Re-run that test after any sshd change.
   `deploy` has no sudo (no password, no sudoers entry; only the `docker` group), so root edits go through the Contabo VNC console as root, or a privileged
   container: `docker run --rm --privileged --pid=host alpine nsenter -t 1 -m -u -n -i sh -c '/usr/sbin/sshd -t && systemctl reload ssh'` (the `docker` group is
   effectively root).
3. ✅ **UptimeRobot (done 2026-10-28):** free plan, HTTP monitors every 5 min on `https://carsua.app/healthz` and the home page, email alerts. One healthchecks.io check per future cron job.
4. ✅ **Cloudflare settings (done 2026-10-28):** Full (strict), Always Use HTTPS, Min TLS 1.2, Automatic HTTPS Rewrites, HTTP/2 + HTTP/3 (Speed → Settings →
   Protocol; not on the Network page), Browser Cache TTL "Respect Existing Headers", Rocket Loader off, Bot Fight Mode, and one WAF rate-limit rule `api-lookup-limit`
   (Security → Security rules → zone level, not the Enterprise account WAF): `starts_with(uri.path, "/api/plate") or starts_with(…, "/api/vin")`, per IP, 30 requests
   / 10 s, Block 10 s (verified: ~30 × 200 then 429). HSTS is sent by Caddy (`max-age=31536000; includeSubDomains; preload`), so Cloudflare's HSTS toggle stays off (a second source would
   duplicate or override it). Not done: "Under Attack" is a manual toggle for incidents. DNSSEC was turned off at Squarespace for the nameserver move and re-enabled
   on 2026-11-26 (Cloudflare signs the zone, DS record added at Squarespace → DNS → DNSSEC).
5. **Pre-deploy security gate** ([security-checklist.md §7](security-checklist.md)), partly done 2026-10-28. Passed against the live site: `pnpm audit --prod` has
   no high/critical (nodemailer ^10.2.1 and `fast-uri >=4.2.3` bumped; the one left is a low `deepmerge` with no patch, accepted), HSTS/nosniff/Referrer/Permissions
   headers, `/api/docs` is not Swagger, `/api/admin/*` anonymous → 401, cross-site POST → 403, rate limits → 429 on `/api/plate/*` and `/api/auth/google`.
   Also passed: `gitleaks` on all 558 commits (clean); `trivy fs` on the lockfile + `infra/` (0 HIGH/CRITICAL); `nmap` of the VPS (only 22/80/443 reachable, 5432/6379/8088
   filtered; an open port 53 seen from the dev PC was the local network intercepting DNS, not the VPS: `ss` shows only loopback listeners and no container publishes 53);
   session cookie flags (`carsua_sid` HttpOnly + Secure + SameSite=Lax) and sign-out deleting the `app.sessions` row (count 5 → 4 → 5); email sign-in via Resend.
   ZAP baseline (passive, public pages): 0 FAIL, 9 WARN, all accepted: CSP not enforced (Report-Only, below), COEP/COOP missing (would break the YouTube/Disqus/Sketchfab
   embeds and the Google sign-in popup), `?lang=` reflection is whitelisted by `resolveLang`, the rest is cache/comment noise. `trivy image` (api/alpr, HIGH+CRITICAL): ~55 Debian OS
   findings per image with no fix available (re-scan after base-image bumps), plus 7 HIGH in the npm bundled with `node:24-slim`, now removed in `apps/api/Dockerfile`.
   Gotcha: Cloudflare Bot Fight Mode challenges GitHub runner IPs (403), so the post-deploy public `/healthz` check in `deploy-api.yml` is advisory only.
   Account-deletion test with a throwaway account done 2026-11-13 (delete, restore, purge, ledger, scratch replay: [privacy-compliance.md](privacy-compliance.md) Step 5).
   Still open: enforce CSP (Report-Only in `infra/Caddyfile`, after ~1 week of clean reports), re-run `trivy image` after the next base-image update.
6. ✅ **Browser smoke test (done 2026-10-28):** home, plate page, link-preview card, Google login (authorised origin `https://carsua.app`), Telegram login (`/setdomain carsua.app`;
   check `TELEGRAM_BOT_USERNAME` is the production bot), a real email through Resend (`MAIL_FROM` is `carsua <noreply@carsua.app>`), VIN lookup, camera recognize
   (ALPR), Maps key restricted to the `carsua.app` referrer, Disqus.
7. **Secrets hygiene (rotation skipped by choice 2026-10-28).** Dev values were visible in screenshots/chat during the first deploy: rotate `POSTHOG_PERSONAL_API_KEY` and any other key you consider exposed.
   The production `AUTH_SECRET` and `POSTGRES_PASSWORD` are separate from the dev ones. Optional secrets still unset: `SENTRY_DSN` (only `VITE_SENTRY_DSN` is set, so
   server errors are not tracked), `PLATE_RECOGNIZER_CLOUD_TOKEN`. `TURNSTILE_*` is set (2026-10-27).
8. **Ingest cron (live 2026-10-28).** `deploy-ingest.yml` (runs when `scripts/**`, shared, db, `infra/vps/*ingest*` change, after the api deploy) builds `scripts/Dockerfile`, pulls it on the VPS,
   writes `/opt/carsua/env/ingest.env` (`DATABASE_URL`, `HC_PING_*`), syncs `run-ingest.sh` / `ingest-status.sh` / the compose file and installs
   `infra/vps/ingest.cron` as the `deploy` user's crontab (replaces it; it was empty). Jobs: `news`, `social`, `wanted` + `wanted-plates` (Garpun, 04:45) + `auctions` (SETAM lots, 04:55) + `prozorro-auctions` (Prozorro.Sale vehicle auctions, 05:05) daily, `auction-proceedings` (debtors register, reasons for SETAM lots, Sunday 02:10, ~800 MB download), `dtp-patrol` (road-crash XLSX, 5th of the month 05:35) and `dtp-hazards` (hazardous sections, 10 Feb 05:45), `rdw-recalls` (2nd of the month 05:55) and `ca-recalls` (3rd of Jan/Apr/Jul/Oct 06:15, ~200 MB download), `plates` Tue + Fri
   (crontab times are the VPS's local time, CET). Details, the first-load procedure and gotchas: SCHEDULE.md. Check: `crontab -l`,
   `~/ingest-status.sh`, `SELECT * FROM registry.job_runs ORDER BY id DESC`. Skipped for now (2026-10-28), so ingest failures are not alerted: create one healthchecks.io check per job (news/social/wanted/wanted-plates/auctions/prozorro-auctions 1 d,
   plates 7 d + 1 d grace, dtp-patrol 35 d + 3 d grace, dtp-hazards 400 d + 7 d grace, rdw-recalls 35 d + 3 d grace, ca-recalls 100 d + 7 d grace), add the GitHub secrets `HC_PING_NEWS|SOCIAL|WANTED|WANTED_PLATES|AUCTIONS|PROZORRO_AUCTIONS|AUCTION_PROCEEDINGS|PLATES|DTP_PATROL|DTP_HAZARDS|RDW_RECALLS|CA_RECALLS` to the `production` environment, re-run `deploy-ingest`.
   A `plates` run that loaded something runs `backup.sh archive` + `full` by itself. The first manual load (2026-10-28) is written up in
   `docs/plan-done.md` "Ingest cron".
   First load of war-loss history (2026-11-05): migration 0100 creates `registry.war_losses_daily`; after the `deploy-ingest` run finishes, `bash /opt/carsua/compose/run-ingest.sh losses` once (pages russianwarship.rip `/statistics`, 50 records per call, ~1,700 daily rows, upsert, ~1 min). The API then keeps the newest day current itself (`/statistics/latest` every 6 h, no env var, no cron); a failed fetch is only logged and `/api/losses` keeps answering from the table. Without the first load `/api/losses` answers 404 and the section stays hidden. Re-run the job to repair a gap.
   First load of DREAM recovery projects (2026-11-06): migration 0102 creates `registry.dream_projects`; after the `deploy-ingest` run finishes, `bash /opt/carsua/compose/run-ingest.sh dream` once (public API, no key, one call per project, ~16,000 calls, 5 in parallel, about 15 min; an empty table makes the first run a full load). The cron (05:10) then fetches only projects changed since the newest stored one. Without the first load `/api/dream/summary` answers 404 and the Recovery tab shows "no data". Add `/api/dream/summary` to the Cloudflare Cache Rule (in the text below).

   First load of air-raid alert history (2026-11-04): after the `deploy-ingest` run for that commit finishes, `bash /opt/carsua/compose/run-ingest.sh alarm-history` once (downloads the MIT siren CSVs from GitHub, replaces `registry.alarm_history_daily`, ~1 min; the VPS has no pnpm and the image carries no `alarm-history.csv.gz`). Without it `/api/alarms/history` answers 404. No cron yet.
   One-off seed tables (`registry.tuning_links`, `oem_links`, `alarm_history_daily`): `run-ingest.sh seed-if-empty` loads their seed CSVs only into empty tables, and the MOT seed (`scripts/seed-data/mot.csv.gz`) into the `mot_*` tables when it holds more years than `mot_meta.years` (never a downgrade; the log says `mot: … skipped` or `loaded`). It runs by itself (non-fatal) after the migration in `deploy-api.sh` and at the end of `deploy-ingest.yml`; run it by hand if either log shows `warn: seed-if-empty failed` (the ingest image must be the one built with the three seed files). Verify with `ingest-status.sh` and a `count(*)` on each table (PLAN.md "One-off seed tables").
   First load of open data round 3 (2026-12-15): `run-ingest.sh traficom-seed` then `run-ingest.sh obfcm-seed` once (seconds; load the committed `fi-vehicle-stats.csv.gz` / `fuel-real-world.csv.gz`, which `.dockerignore` now lets into the ingest image), after the `deploy-ingest` run for the commit finished. The VPS has no pnpm, so `pnpm ingest:ratings:csv` does not work there. Then purge the Cloudflare cache for `/api/fi-stats` and `/api/fuel/real-world` (empty answers are cached up to 24 h).
   First load of road safety: `run-ingest.sh dtp-seed` once (loads the committed `dtp-*.csv.gz`; `.dockerignore` lets only those seed files into the ingest image), after the `deploy-ingest` run for that commit finishes. Without it `/api/road-safety/*` answers 404 until the 5th-of-month `dtp-patrol` run.
   `stats_region_facet` (regional fleet: road-safety per-100k map, `/stats` map modes) is only rebuilt by `refreshDerived()`; if it is empty on the VPS (per-100k map grey, legend 0-0) run `run-ingest.sh region-facet` once (2026-11-01 fix), then purge `/api/road-safety/*` + `/api/stats/*` at Cloudflare (the null-rate 200 is edge-cached).
   The same holds for `stats_region_brand` (`/stats?logos=1` map markers; empty ⇒ `/api/stats/region-brands` answers `{"regions":[]}` and no logos show, found on prod 2026-11-05): run `run-ingest.sh region-brand` once, then purge `/api/stats/region-brands` (edge TTL 6 h).
   `stats_by_month` (the /stats monthly trend, migration 0092) is created `WITH NO DATA`: until it is refreshed `/api/stats/monthly` answers `{"months":[]}` and the panel stays hidden. It is filled by `refreshStats` on the next `plates` ingest, or by hand (about 12 s): `REFRESH MATERIALIZED VIEW registry.stats_by_month`; then purge `/api/stats/monthly` at Cloudflare if the empty answer was cached (2026-11-03). Migration 0093 rebuilds it with an `is_car` column and `WITH DATA` (about 12 s inside the migration), so it is filled from the deploy on.
   First load of Prozorro.Sale auctions: merge, let the API deploy run migration 0087 (new table, backward compatible) and `deploy-ingest` install the cron, then load the **local dump** instead of crawling (automated: `bash infra/vps/load-prozorro-dump.sh <dump.sql.gz> [ssh-host]` does the steps below: empty-table check, copy, load, one daily run, cleanup) (a full crawl is 26 min and 674k records): `scp prozorro_auctions.sql.gz deploy@<vps>:~/` (made locally with `pg_dump --data-only --inserts --on-conflict-do-nothing -t registry.prozorro_auctions | gzip`, 14 431 rows, 8.1 MB, kept outside the repo), `SELECT count(*) FROM registry.prozorro_auctions` (expect 0), then `gzip -dc prozorro_auctions.sql.gz | docker compose exec -T postgres psql -U carplates -d carplates -v ON_ERROR_STOP=1` from the compose directory (psql must know `\restrict`, else delete those two lines; no TRUNCATE, `registry.registrations` untouched, a repeat is harmless), then `run-ingest.sh prozorro-auctions` once (reads from the newest stored change minus 1 day; expect only a few inserted rows) and delete the dump. Without a dump: `docker compose run --rm --no-deps -T --user "$(id -u):$(id -g)" ingest tsx src/prozorro.ts --from 2017-01-01` (silent until the end; use `tmux`/`nohup`).
   First load of Garpun + SETAM (2026-10-31): `run-ingest.sh wanted-plates` once, and the SETAM backfill `docker compose run --rm --no-deps -T --user "$(id -u):$(id -g)" ingest tsx src/auctions.ts --all` (`run-ingest.sh auctions` loads only the newest 2 files). If `/api/auctions/stats` was requested while the table was empty it keeps serving zeros (API memory 10 min + Cloudflare 5 min): restart the live api colour, then purge that URL. Details: `docs/garpun-auctions-plan.md`.
   First load of the debtors register (2026-11-04, **done on the VPS: 1 309 of 3 982 proceedings, ~3 min**), **after** the SETAM backfill (it only keeps proceedings of lots already in `auction_lots`, so on an empty table it finds nothing): merge, API deploy (migration 0095), `deploy-ingest` (cron), then once `bash /opt/carsua/compose/run-ingest.sh auction-proceedings` (as the deploy user; the bare `docker compose run` fails outside the compose dir) (~800 MB temp ZIP in the container `/tmp`, parsing ~15 s). Without it the weekly Sunday run fills the table. **Order for a fresh environment:** `plates` (registry) -> `auctions --all` -> Prozorro dump (`load-prozorro-dump.sh`) -> `auction-proceedings`; the daily jobs then keep everything current.

9. Housekeeping: ✅ Contabo snapshot taken 2026-10-28 (auto-deletes 2026-11-27, take a fresh one before risky changes; a rollback also reverts the DB, so re-apply the newest nightly dump after); ✅ Telegram `@WebpageBot` refresh of `https://carsua.app` (card shows title, description and OG image; send each older shared plate/VIN URL separately, X needs nothing since nothing was shared there). Open: the Dependabot PRs (count not re-checked since 2026-10-27; keep the version pins from CLAUDE.md).

### Longer term

- Origin locked to Cloudflare with Authenticated Origin Pulls (done 2026-11-17: Zone-level AOP with our own CA, Caddy `require_and_verify`, secret `CF_AOP_CERT`; a direct hit fails the TLS handshake). Second layer, the firewall allowlist `infra/vps/cf-firewall.sh` (Cloudflare ranges only on 80/443/443-udp), applied 2026-11-17 and enabled via `/opt/carsua/env/cf-firewall.enabled`; a direct hit now times out. One command sets it up on any host (new or existing): `bash /opt/carsua/compose/cf-firewall.sh enable` as root (unit, cron, apply, self-check, flag; step 7 of the new-VPS list). Details and gotchas: [origin-hardening-plan.md](origin-hardening-plan.md) H3.
- Redis throttler store (not used by the app yet, so Redis is not in the compose file); until then limits are per-process and reset on restart,
  and blue/green briefly runs two api processes.
- CSP is Report-Only; enforce after a clean week (the Zod `eval` violations are fixed, `lib/zod-config.ts`; recheck Lighthouse `inspector-issues` first). Cloudflare IP ranges in the Caddyfile: re-check against cloudflare.com/ips occasionally.
- Caddy edge `rate_limit` needs a custom build — left to Cloudflare's rule + the Nest throttler.
- Pin GitHub Actions by commit SHA once stable (Dependabot already tracks them).

## HTTP/2, HTTP/3, compression, caching

The Nest/Fastify API speaks plain HTTP/1.1 and does **no compression**; it sets `Cache-Control` itself (`apps/api/src/spa/spa.controller.ts`:
hashed `/assets/*` long-cache; `index.html` / `sw.js` / `registerSW.js` / `manifest.webmanifest` `no-cache`). TLS, h2, h3, compression and edge
rate limiting belong to the proxy. The real config is `infra/Caddyfile` + `infra/docker-compose.prod.yml`. Local dev (Vite `:5173`) is HTTP/1.1
and unbundled, so it says nothing about production.

**Caddy (in use)**

- Enables **h2 and h3 by default** and advertises h3 via `Alt-Svc` (browsers use h2 on the first visit, h3 afterwards).
- Compose publishes **only `443/tcp`** (origin lockdown H4, code 2026-11-18; 80 and 443/udp are closed). Browsers speak h3 to Cloudflare, which reaches the origin over TCP,
  so the origin needs no UDP. Without Cloudflare in front (grey cloud, another CDN) you would need `443:443/udp` again for h3: [origin-hardening-plan.md](origin-hardening-plan.md) H4.
- Stock Caddy 2 ships **zstd and gzip only** — `encode br` fails to load ("module not registered: http.encoders.br", verified 2026-10-15).
  Brotli to browsers comes from Cloudflare, but only when the origin response is **uncompressed**: it passes an already gzip/zstd response
  through (seen 2026-10-28: `content-encoding: gzip` with `accept-encoding: br`). The Caddyfile therefore compresses only requests without
  `CF-Connecting-IP` (`@direct`); after deploying it, check `curl -sI -H 'accept-encoding: br' https://carsua.app/assets/<file>.js` shows
  `content-encoding: br` (purge the Cloudflare cache first: the gzip copy is cached for a year). Cloudflare → Speed → Optimization →
  Content Optimization → Brotli must be on.
- **Who compresses what (checked 2026-11-18, DevTools + curl).** For browser traffic only Cloudflare compresses: Nest sends plain, Caddy skips
  `Cf-Connecting-Ip` requests (`@direct`), and the zone's only Compression Rule (added 2026-11-18, see the next bullet) forces br then gzip. Before that rule the zone default applied:
  Cloudflare picked br / zstd / gzip from the browser's `Accept-Encoding`; `/api/me` (about 12.7 kB body) came back `content-encoding: zstd`.
  **Tiny bodies are left plain**: `/api/stats/version` (34 bytes) has no `Content-Encoding` whatever the `Accept-Encoding` (this is Cloudflare's behaviour,
  our code has no size check). The "1.7 kB" in the DevTools Size column of small calls is mostly response headers (the CSP alone is about 1.5 kB), not the body.
  The origin leg therefore carries plain bytes on purpose (Cloudflare then picks br/zstd per browser); fine for small JSON.
- **Chrome/Edge/Firefox get zstd, not Brotli** (measured 2026-11-18, `curl` with the `Accept-Encoding` below against `/assets/index-*.js`, 113,724 B raw):
  `br` or `gzip, deflate, br` → br **33,005 B**; `gzip, deflate, br, zstd` (what current Chrome/Edge/Firefox send) → zstd **34,481 B**; `gzip` → 33,156 B.
  Cloudflare's zstd is about 4 % larger than its gzip, and its br is about level 4 (local br4 = 32,998 B; br11 = 28,297 B, -15 %). For hashed assets cached
  at the edge for a year, size beats compression speed, so Brotli is the better pick. **Fixed 2026-11-18:** Cloudflare → Rules → **Compression Rules** → "Prefer Brotli over zstd" (All incoming requests, "Enable Brotli and Gzip Compression", i.e. br then gzip, never zstd).
  Verified in Chrome DevTools: `content-encoding: br` over h3 on all `/assets/*.js`. Do not delete the rule or Chrome goes back to zstd; re-check with
  `curl -s -o /dev/null -D - -H 'accept-encoding: gzip, deflate, br, zstd' https://carsua.app/assets/<hash>.js | grep -i content-encoding` (must be `br`).
  Precompressing br11 at build time would save a further 15 % but needs the origin to serve `.br` files and Cloudflare to pass them through; not done.
- **`Cf-Connecting-Ip` and friends are invisible in DevTools** (browser to Cloudflare leg only). Cloudflare adds `Cf-Connecting-Ip`, `Cf-Ipcountry`, `Cf-Ray`,
  `Cf-Visitor`, `X-Forwarded-For/Proto`, `Cdn-Loop` on the way to Caddy. To see them, read the Caddy JSON access log
  (`docker compose logs caddy --tail 20`; on in the `carsua.app` site since 2026-11-27, `/healthz` skipped, `Cookie`/`Authorization` redacted by Caddy).
  A direct `curl` to the origin cannot show them: without Cloudflare's client cert (AOP mTLS) the TLS handshake fails.
- **`/api/stats/version` is deliberately not edge-cached** (excluded in the "Cache API rollups" rule, no `Cache-Control`): it is the "did the data change?" probe
  (`getDataVersion` in `apps/web/src/lib/api.ts`, offline-copy staleness check), so a cached answer would delay that detection. If origin load ever matters,
  the only sane option is a very short edge TTL (about 10-30 s) plus a rule entry.
- Do not add a second `Cache-Control` for `/assets/*` in Caddy — the app already sends the right one. Put a Caddy/CDN cache in front of `/og/*`.

**nginx (alternative, not used)** — `listen 443 ssl;` + `listen 443 quic reuseport;`, `http2 on; http3 on;`,
`add_header Alt-Svc 'h3=":443"; ma=86400' always;`, `gzip on` (brotli needs the `ngx_brotli` module), `proxy_pass http://127.0.0.1:3000`.

**Cloudflare in front** — h2/h3 + Brotli on by default; hashed `/assets/*` cached at the edge; SSL mode Full (strict). The client IP arrives in
`CF-Connecting-IP` (Fastify `trustProxy` + throttler tracker; only trust Cloudflare's IP ranges). The global rollups (`/api/stats/*` except `version`, `/api/fuel/stats`,
`/api/fuel/powertrains`, `/api/safety/stats`, `/api/road-safety/*`, `/api/wanted/stats`, `/api/auctions/stats`) send `Cache-Control: public, max-age=300`, but Cloudflare does not cache
JSON by default, so a Cache Rule "Cache API rollups" (created 2026-10-29, verified MISS → HIT) makes it effective at the edge: custom expression
`(http.host eq "carsua.app" and ((starts_with(http.request.uri.path, "/api/stats/") and http.request.uri.path ne "/api/stats/version") or starts_with(http.request.uri.path, "/api/road-safety/") or starts_with(http.request.uri.path, "/api/auctions/photo/") or http.request.uri.path in {"/api/stats" "/api/fuel/stats" "/api/fuel/powertrains" "/api/safety/stats" "/api/wanted/stats" "/api/wanted/theft" "/api/auctions/stats" "/api/auctions/prices" "/api/alarms" "/api/alarms/history" "/api/alarms/stats" "/api/losses" "/api/losses/history" "/api/dream/summary" "/api/search/semantic" "/api/search/semantic/similar"}))`,
"Eligible for cache", Edge TTL "Use cache-control header if present, bypass cache if not", Browser TTL "Respect origin TTL". `/api/stats/*` (not the other rollups) sends `STATS_CACHE` instead: `max-age=300, s-maxage=21600, stale-while-revalidate=3600` (edge 6 h; every api deploy purges the exact stats URLs plus the `/api/stats/` prefix, best-effort; after a cron or ingest refresh purge them by hand if 6 h of lag matters). Live rule updated with `"/api/auctions/stats"` on 2026-10-31 (verify MISS then HIT after the API deploy; `/api/auctions/lots` is per-query and not edge-cached). `"/api/alarms"` (air-raid alerts, `ALARM_CACHE` = `max-age=30, s-maxage=30`) is in the live rule (added and verified MISS then HIT on 2026-11-04). `"/api/alarms/history"` (history rollup, `STATS_CACHE`), `"/api/alarms/stats"` (`max-age=30, s-maxage=30`), `"/api/losses"` and `"/api/losses/history"` (war-loss figures, `STATS_CACHE`) are all in the live rule (verified MISS then HIT / HIT on 2026-11-05). `"/api/wanted/theft"` (per-model theft rate, `ROLLUP_CACHE`, query string `make` + `model`) and `"/api/auctions/prices"` (`STATS_CACHE`, query `make` / `model` / `source`) were added to the expression in the repo on 2026-12-14 (live rule: paste, then verify MISS then HIT with the query string; the cache key includes it). `/api/stats/ownership` and `/api/stats/vin-flags` fall under the `/api/stats/` prefix already. Paste it via
"Edit expression" and never switch back to the builder (it cannot show `starts_with` / `in {}` and wraps the text into a wildcard value).

Per-model lookups (`/api/vdb`, `/api/rdw`, `/api/rdw/recalls`, `/api/wiki`, `/api/wiki/image`, `/api/wiki/recolor`, `/api/wiki/photos`, `/api/tuning`, `/api/showroom`; keyed on brand/model/year, never on a plate or VIN) send
`Cache-Control: public, max-age=3600, s-maxage=86400` (recalls `max-age=900, s-maxage=3600`; `lookupCacheInterceptor` in `common/cache.ts`), and
`no-store` with `refresh=true`; `/api/vdb/stats` reuses the 5 min rollup value. A second Cache Rule "Cache model lookups" (created 2026-10-29, verified MISS → HIT; `refresh=true` stays DYNAMIC)
makes it effective: expression
`(http.host eq "carsua.app" and (http.request.uri.path in {"/api/vdb" "/api/vdb/stats" "/api/rdw" "/api/rdw/recalls" "/api/wiki" "/api/wiki/image" "/api/wiki/recolor" "/api/wiki/photos" "/api/tuning" "/api/showroom" "/api/showroom/detail"} or starts_with(http.request.uri.path, "/api/catalog/") or starts_with(http.request.uri.path, "/api/wiki/paint/")) and not http.request.uri.query contains "refresh")` (live since 2026-11-04, MISS then HIT on tuning and showroom),
"Eligible for cache", Edge TTL "Use cache-control header if present, bypass cache if not", Browser TTL "Respect origin TTL", cache key left at default
(full path + query string; do **not** enable "Ignore query string"). `/api/plate/*` and `/api/vin/*` stay uncached (per vehicle). A new cacheable endpoint must be added to the matching rule expression too; verify MISS then HIT
(first request MISS or EXPIRED, second HIT; `refresh=true` stays DYNAMIC).

**Model catalog (2026-10-30, both rules created and verified MISS then HIT on `/cars`, `/cars/bmw`, `/api/catalog/makes`):** `/api/catalog/:make/:model` sends the per-model `LOOKUP_CACHE` value, so extend the "Cache model lookups" expression with
`or starts_with(http.request.uri.path, "/api/catalog/")` (inside the `http.host` group, before `and not ... "refresh"`). The `/cars/*` HTML is not cached by Cloudflare by default; the api sends
`public, max-age=0, s-maxage=86400, stale-while-revalidate=604800` for existing catalog pages, so add a Cache Rule "Cache catalog pages": `(http.host eq "carsua.app" and (http.request.uri.path eq "/cars" or starts_with(http.request.uri.path, "/cars/")))` (`/cars` itself has no trailing slash, so `starts_with "/cars/"` alone misses the hub),
"Eligible for cache", Edge TTL "Use cache-control header if present, bypass cache if not", Browser TTL "Respect origin TTL", default cache key (the `?lang=` query must stay in it). Target: 90 % or more cache hit ratio on `/cars/*`.
Verify MISS then HIT for both. Every api deploy purges the `<host>/cars` and `<host>/api/catalog/` prefixes (`deploy-api.yml`): the HTML names the hashed web assets, and a stale copy (seen 2026-10-30, 3 h old after a deploy) runs the old UI. The monthly ingest does not purge these: pages are at most a day stale; purge `/cars` by prefix (or everything) after a big re-ingest if that matters. After the first prod deploy run
`ssh deploy@<ip> bash /opt/carsua/compose/run-ingest.sh catalog` once (the VPS has no pnpm; the `catalog` job runs `tsx src/catalog-build.ts` in the ingest image, 15-25 min on the real registry (24.7M rows; the job timeout is 60 min, `jobs.ts`: a 20 min limit cut the second run on 2026-10-30, leaving the previous catalog intact because the tables are replaced in one transaction at the end; watch it with `bash /opt/carsua/compose/ingest-status.sh`), logged in `registry.job_runs`; ingests run it through `db:refresh-derived` from then on; needs the `deploy-ingest` run for this commit finished first); until then the catalog is empty and `/sitemap-cars.xml` has no URLs.

**Brand pronunciation (2026-11-07):** `/api/brands/:slug/pronunciation` sends `LOOKUP_CACHE`; extend the "Cache model lookups" expression with `or starts_with(http.request.uri.path, "/api/brands/")` (inside the `http.host` group, before `and not ... "refresh"`) and verify MISS then HIT. Not in `PUBLIC_API_PATH_PREFIXES`. After `run-ingest.sh brand-pronounce`, purge the `<host>/api/brands/` prefix; `hasPronunciation` on the catalog makes appears after the hourly catalog reload.

**Changing catalog names or taxonomy later** (`scripts/src/catalog-overrides.csv`, `catalogKey.ts`): (1) commit and push, and let the `deploy-ingest` run for that commit finish (the CSV lives in the ingest image); (2) `run-ingest.sh catalog`, check with `ingest-status.sh` (done = no ingest container and `catalog | ok`; `timeout` means the old image or a limit, the previous catalog stays); (3) the api keeps the catalog in memory and reloads it hourly (the new names show within an hour; an empty snapshot is retried after a minute); (4) after the reload, purge the `<host>/cars` and `<host>/api/catalog/` prefixes in Cloudflare (Custom purge, **Prefix**: the "URL" mode takes exact URLs only, no wildcards; purge after the reload or the edge re-caches the old names). **Never start the idle api colour by hand** (`docker compose restart api-blue` when green is the live one starts a stale container, and Caddy then splits traffic across both colours; stop it again with `stop`). To force a reload, restart the colour that is running (`docker compose ps` shows which; a few seconds of errors) or do a normal api deploy. Search Console and Bing Webmaster Tools already hold `sitemap.xml` (Bing was imported from Search Console); nothing to resubmit for new names.

`/.well-known/openapi.json` (curated public OpenAPI, `apps/api/src/openapi/public-doc.ts`) is always on and needs no env var; `ENABLE_SWAGGER` still only
controls the full Swagger UI at `/api/docs`. `llms.txt`, `.well-known/ard.json` and `ai-catalog.json` ship with the web build (`apps/web/public/`).

**Pitfall: Browser Cache TTL.** Cloudflare → Caching → Configuration → **Browser Cache TTL must be "Respect Existing Headers"**. At its 4-hour
default it rewrites the app's `no-cache` on `sw.js` / `index.html` / `registerSW.js` to `max-age=14400`, so browsers keep the old service
worker for hours after a deploy and the "new version" banner shows late or not at all (found 2026-10-27 via `cf-cache-status: EXPIRED` +
`cache-control: max-age=14400`). After changing it, purge `/sw.js` (Custom Purge) and re-check with `curl -sI https://carsua.app/sw.js`:
expect `cache-control: no-cache`.

**Verify**

```bash
curl -sI --http2 https://carsua.app | head -1        # HTTP/2 200
curl -sI --http3 https://carsua.app | head -1        # HTTP/3 200 (needs a curl built with HTTP/3)
curl -sI -H 'accept-encoding: br' https://carsua.app/assets/<hashed>.js | grep -i 'content-encoding\|cache-control'
```

Or DevTools → Network → right-click the header row → enable **Protocol** (`h2` / `h3`).

**Production-like check on your machine** — `pnpm preview:prod` = `pnpm build` + the API with `apps/api/preview.env` (`WEB_DIST_DIR=../web/dist`),
so Nest serves the built SPA on `:3000` (stop `pnpm dev`'s API first or pass `PORT=3100`). Still HTTP/1.1 and **uncompressed** — judge transfer by
gzip/brotli sizes. The PWA service worker is active there: use DevTools → Application → "Update on reload" / clear storage when comparing runs.
