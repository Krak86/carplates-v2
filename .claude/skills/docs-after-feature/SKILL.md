---
name: docs-after-feature
description: Docs bookkeeping after a feature or user-visible change - plan-done, PLAN.md, features-reference, release entry, About page, and the app version (v2.<commit count>).
when_to_use: Use after finishing a feature or any change to apps/web or user-visible shared/api behavior, before writing the final commit message.
---

Write-up → `plan-done.md`, one-line ✅ → `PLAN.md`, conventions → `features-reference.md`, user-facing → the newest month file `shared/src/releases/<yyyy-mm>.ts`
(only `new` mailed; new day ⇒ rebuild shared (`LATEST_RELEASE_DATE` is read from the newest month file by `web/latest-release-date.ts`, nothing to bump; restart the dev server); **new month ⇒** a new month file, plus `RELEASE_MONTHS` in `releases/core.ts`, the barrel `releases.ts` and the loader map in `web/src/routes/releases/months.ts`); new feature/source → `AboutRoute.tsx`
(`FEATURES`/`SOURCES` + `about.brief|feature|source.*`, ua/ru/en).

**AI**: a feature that starts or stops using a model or AI service (even an already listed one) updates `web/src/routes/ai/models.ts` and the `ai.*` strings (`.claude/rules/ai-models.md`).

**App version**: on any change to the web app (`apps/web`, user-visible `shared`/`api` changes), set `version` on that day's
release entry (month file) to `v2.<git rev-list --count stage>` (+1 if the commit isn't made yet), overwriting the earlier value for that day.
The footer version itself is computed at Vite start (restart `pnpm dev` to refresh it).
