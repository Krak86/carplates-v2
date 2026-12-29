---
name: react-new-public-route
description: Checklist for adding a public web route or a below-the-fold LazySection - titles, sitemap/SEO static page entry, page width, throttling, shareable sections.
when_to_use: Use when adding a new page/route to apps/web, a new LazySection, or a shareable section.
---

## New public route

`ROUTE_TITLE_KEYS` (`useDocumentTitle.ts`), a `STATIC_PAGES` entry (ua/ru/en) in `apps/api/src/spa/spa-text.ts` (else `noindex`, no sitemap), `max-w-6xl` page width. Add `@Throttle` (`common/throttle.ts`) to any enumerable lookup.

## Lazy sections

Below-the-fold sections are `LazySection`s; a new shareable one must list its id in `sections` (and `lib/share-section.ts`). Shared pure helpers of lazy chunks go in `vite.config.ts` `HELPER_GROUPS`.

Routes load i18n packs via `lazyWithPacks` (see `web-react.md`). If the route calls a new `/api/*` endpoint, also use `nestjs-new-endpoint`; finish with `docs-after-feature`.

Library skills (vendored, rules win): `vercel-react-best-practices` (`bundle-*`, `async-*`, `rendering-*`) for the new page or LazySection; `react-router` (Declarative mode) for routing. Overrides in `.claude/rules/web-react.md`.
