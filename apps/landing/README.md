# @carplates/landing

Static Astro site (uk at `/`, `/ru/`, `/en/`) for Cloudflare Pages: data stories, brand and region pages built from Strapi (`apps/cms`, published content only) and our public API. Plan: `docs/stack-expansion-plan.md` Phase 5. Conventions: `docs/features-reference.md` "Landing". Pages settings, variables and the publish hook: `docs/deploy.md` "Astro landing on Cloudflare Pages".

```sh
pnpm dev:landing                                  # needs the network: the loaders read production
pnpm --filter @carplates/landing build            # shared is built first when you use the `...` form below
pnpm --filter @carplates/landing... build         # what Cloudflare Pages runs
pnpm --filter @carplates/landing type-check | lint | test
```

Build settings come from `src/env.ts` (optional, defaults point at production). Put overrides in a git-ignored `apps/landing/.env.local`:

| Name             | Default                   | Meaning                                                                                     |
| ---------------- | ------------------------- | ------------------------------------------------------------------------------------------- |
| `SITE_URL`       | `https://data.carsua.app` | canonical, hreflang, sitemap and OG urls (`http://localhost:4321` under `astro dev`)        |
| `APP_URL`        | `https://carsua.app`      | the main app: every link from the landing to it (`http://localhost:5173` under `astro dev`) |
| `CMS_URL`        | `https://cms.carsua.app`  | Strapi origin                                                                               |
| `CMS_API_TOKEN`  | none                      | the `builds` API token (optional; the loaders always pass `status=published`)               |
| `CARSUA_API_URL` | `https://carsua.app`      | our public API                                                                              |
| `BRANDS_LIMIT`   | `30`                      | how many of the biggest makes get a page (one paced API call each)                          |

Under `pnpm dev:landing` the two link origins default to the local servers (landing 4321, web 5173, `pnpm dev`), so no click leaves for production; data still comes from the production CMS / API. A build always defaults to production. The admin page of the web app and the sidebar of the Angular admin link to the landing (`LANDING_URL`).

An empty CMS builds fine (empty states); an unreachable or malformed CMS / API answer fails the build.
