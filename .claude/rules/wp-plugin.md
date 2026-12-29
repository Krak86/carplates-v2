---
paths:
  - 'apps/wp-carsua/**'
  - 'infra/wp-mu-plugins/**'
  - 'infra/vps/deploy-wp.sh'
  - 'infra/ci/sync-wp-env.sh'
  - '.github/workflows/deploy-wp.yml'
---

# apps/wp-carsua (WordPress partner plugin)

Plan: `docs/stack-expansion-plan.md` Phase 7 and PLAN.md "Phase 7" boxes 7.0-7.8 (read the section first). Skills: `wp-plugin-development`, `wp-block-development`, `wp-phpstan`, `wp-playground`, `wp-blueprint`, `wp-abilities-api` (7.6 only), `wp-wpcli-and-ops` (demo site). **These rules win over the vendored skills.**

- **A plugin for partner sites, not a second CMS.** Strapi + Astro keep the content job; no headless WordPress (owner, 2026-12-23).
- **Outside the pnpm workspace** (like `apps/cms`): own `package-lock.json` and `composer.lock`, exact pins, never `@latest`.
- **PHP runs through Docker only** (a pinned `composer` image): no local PHP or Composer on the dev machine, and no Python.
- Plugin header: `Requires at least: 6.9`, `Requires PHP: 8.1`, tested up to 7.2. The demo site may run newer PHP; the plugin must not need it.
- **No plate or VIN logic**: only trim, non-empty and a max length. Never copy `normalizePlate`; carsua.app normalizes on arrival.
- The result page is `https://carsua.app/<encodeURIComponent(query)>` (the app's `/:query` route), so a plain GET form cannot build it: a small view script opens it, and without JS the block shows a link to carsua.app.
- `?lang=` takes carsua codes `ua` / `ru` / `en` (**not** `uk`): map the WordPress locale.
- carsua data only from the **public** API list (`PUBLIC_API_PATH_PREFIXES`, `apps/api/src/openapi/public-doc.ts`), aggregates only, server-side `wp_remote_get`, shape checked, cached in a transient. carsua being down must never break a partner's page.
- Sanitize input, escape output late, nonce **and** capability check on every write. `uninstall.php` removes our options and transients, nothing else.
- UI strings: uk / ru / en, `-` not an em dash. Styles inherit the partner's theme.
- Tests never call production: stub the carsua API (`tests/playground/stub-carsua-api.php`, mounted by `npm run playground`).
- The shipped zip is an allowlist (`bin/zip.mjs`): a new top-level file or folder the plugin needs goes into `SHIPPED`. The e2e (`tests/e2e/`) runs the unpacked zip, so rebuild and re-zip before `npm run test:e2e`.
- **Never use "Delete plugin" in Playground**: the plugin folder is the mounted working tree, so it deletes the source. Try `uninstall.php` from a temporary mu-plugin.

## Demo site `wp.carsua.app` (`docs/deploy.md` "WordPress demo site")

- Services `wp`, `wp-db`, `wp-cli` in `infra/docker-compose.prod.yml`; vhost in `infra/Caddyfile`. It is production: no experiments there.
- Demo-only code (e.g. the "Site admin" admin bar link to carsua.app/admin) goes to `infra/wp-mu-plugins/` (must-use, mounted outside `wp_files`), never into the partner plugin.
- A new image tag updates PHP, **not** WordPress (core lives in the `wp_files` volume): minor versions by auto-update, a major by `wp core update`.
- Caddy regexps are RE2 (no lookarounds): a bad one stops Caddy, and with it every carsua host. Validate with `caddy validate`.
