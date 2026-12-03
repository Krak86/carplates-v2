# Accessibility (WCAG 2.2 AA) - audit leads and step plan

Status 2026-12-01: **Steps 1 (baseline) and 2 (guard rails) done; no user-facing fix yet.** Linked from `PLAN.md` "Accessibility (WCAG 2.2 AA)".

## 1. Context and method

The original leads came from a **static scan of `apps/web`** on 2026-11-30. Step 1 (2026-12-01) replaced the guesses with a measured baseline (section 3): axe-core in a real browser
plus Lighthouse. No screen reader has been run yet (Step 12), and axe covers only part of WCAG, so "not reproduced" means "axe did not see it", not "fine".

Target: **WCAG 2.2 level AA** for the core flows (search, result, compare, stats, settings, auth). Not a legal requirement today; reasons to do it: a data-heavy public
app, a mobile/PWA audience, and cheap regression guards (lint + axe) once the baseline is clean. Language note: UI ships in several languages with lazy packs, so every
new accessible name is an i18n key (see `docs/features-reference.md` "Language dictionaries"; ua/ru/en minimum, `DELTAS` for gaps).

Rules of the road for every step: UI strings in new keys use "-" not an em dash; tests are colocated; run `pnpm format` first; after a feature update the docs per
`docs/checklists.md` (including the About/release log if user-visible).

## 2. What is already in place (do not redo)

| Area            | Evidence                                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page language   | `<html lang="uk">` in `apps/web/index.html`, kept in sync by `hooks/useDocumentTitle.ts` (`HTML_LANG`)                                                    |
| Reduced motion  | about 23 `@media (prefers-reduced-motion: reduce)` blocks in `styles/global.css`; `useBackgroundParallax`, `useCardMotion`, `view-transition.ts` check it |
| Landmarks       | `<main>` in `components/Layout.tsx:183`                                                                                                                   |
| Names and roles | about 1,100 `aria-*`/`role` usages in 388 files; icon buttons carry `aria-label` (e.g. `StatsMap` zoom)                                                   |
| Live regions    | `role="status"` / `aria-live` in about 40 files (skeletons, banners, quizzes, contact form, sign-out dialog)                                              |
| Modal pattern   | `components/ui/ConfirmDialog.tsx`: `aria-modal`, Escape, Cancel focused by default, no close while pending                                                |
| External links  | `target="_blank"` needs `rel`, lint-enforced via `ExternalLink`                                                                                           |
| Themes          | dark and a blue high-contrast-style theme (`global.css` about 1021-1042); light muted text `hsl(220 9% 46%)` on white is about 4.8:1                      |

## 3. Baseline (measured 2026-12-01) and the gap leads

### 3.1 Method and limits

axe-core 4.14.1 (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`) injected into a local `pnpm dev` through Chrome DevTools, 3 s after load;
light then dark theme flipped live via `data-theme` (so the same DOM is measured twice); 1280x900 and 360x800 (mobile, touch). Lighthouse a11y (snapshot mode) on 2 pages as a cross-check.
Plate = `ВН4399ЕМ`, VIN = `WF0PXXWPDPBL60145`, article = `/read/plates`. The dev DB holds the real registry (about 24.7M rows).

Limits, so the table is not read as "clean = accessible":

- **No "blue" theme exists.** The plan assumed one; the UI has `light` and `dark` (`THEME_MODES` = auto/light/dark) plus an accent picker where blue is the default (no `data-accent`).
  `.blueprint` is a scoped class inside the vehicle size drawing (`CompareSize`, `SizeCarFront`, `VehicleSizeSchema`), not a page theme. The baseline therefore covers 2 themes with the default accent;
  other accents and the `.blueprint` drawings are untested (Step 10).
- **`/settings` redirects to `/` when signed out**, so that column is really the home page; the signed-in settings, `/profile` and `/login` forms are **not audited** (they need a session; prerequisite for Step 6).
- axe finds roughly a third of WCAG issues. Focus order, focus visibility, modal behavior, route announcements, chart text alternatives, motion and zoom/reflow are **not testable by axe**: those leads stay open until their step.
- Data-dependent pages (`/alarms` upstream returned a 503 once) and content that loads after 3 s can differ between runs. Home was clean on one early run (1.5 s wait) and showed the brand-tile contrast failures on the 3 s run.

### 3.2 Findings: page x violation x node count

Cell = node count; `L`/`D` = light/dark when they differ; `a / b` = 1280px / 360px when they differ. `-` = no violation.

| Violation (axe rule, WCAG)               | `/`           | Plate   | VIN | `/compare` | `/stats` | `/settings` (= `/`) | `/alarms` | `/news`   | `/read/plates`      |
| ---------------------------------------- | ------------- | ------- | --- | ---------- | -------- | ------------------- | --------- | --------- | ------------------- |
| `color-contrast` (1.4.3)                 | 24 L, 1 D / 0 | -       | -   | -          | -        | 24 L, 1 D / 0       | 1         | 19 L, 4 D | 8 L, 4 D / 6 L, 4 D |
| `target-size` (2.5.8)                    | -             | 14 / 16 | 12  | -          | -        | -                   | -         | -         | 1 / -               |
| `scrollable-region-focusable` (2.1.1, A) | -             | -       | -   | -          | -        | -                   | - / 1     | -         | -                   |
| `link-in-text-block` (1.4.1, A)          | -             | -       | -   | -          | -        | -                   | -         | -         | 1 D / 1 D           |

**Re-measured 2026-12-01 after N1-N4 and Step 3** (same method; 360px now via device emulation, because Chrome clamps a resized window to 500px). Gone since the first baseline: `aria-hidden-focus` (VIN 3), `label-content-name-mismatch` (plate 3/2, VIN 2/1), `aria-prohibited-attr` (`/alarms` 27/86), the three `landmark-*` rules on `/compare`, `landmark-unique` on `/news`, `page-has-heading-one` and `region` on both result pages. What is left is Step 6/9/10 material (contrast, target size) plus the cheap N5 (`link-in-text-block`) and N6 (`scrollable-region-focusable`). `/settings` still redirects to `/` signed out. Measuring noise: a live theme flip needs about 1.2 s to settle (at 0.3 s `/stats` showed 20 phantom contrast nodes in whichever theme was measured second); this table uses 1.2 s.

**Re-measured 2026-12-02 (after Step 4, then again after Step 5; same method, 3 s load wait, 1.3 s per theme flip).** Fresh load, count per page, `L`/`D` where they differ, `1280 / 360`:

| Page           | color-contrast               | target-size | other |
| -------------- | ---------------------------- | ----------- | ----- |
| `/`            | 4 L, 1 D / 0                 | -           | -     |
| Plate          | -                            | 14 / 16     | -     |
| VIN            | -                            | 12 / 12     | -     |
| `/compare`     | - / 2 L                      | -           | -     |
| `/stats`       | - / 34 L (brand tiles, tabs) | -           | -     |
| `/alarms`      | 1 / 14 L, 1 D                | -           | -     |
| `/news`        | 19 L, 4 D / 50 L, 4 D        | -           | -     |
| `/read/plates` | 8 L, 4 D / 6 L, 4 D          | 2 / 2       | -     |

`link-in-text-block` (N5), `scrollable-region-focusable` (N6) and every level-A rule are gone; what is left is contrast (Step 10) and target size (Step 9). After Step 5 the same pages measured through client-side navigation gave identical numbers at 1280 and, at 360, `/compare` and `/stats` clean, `/alarms` 1, `/news` 19 L / 4 D: the 360 contrast counts depend on what has loaded (brand tiles, chips, fonts), so treat them as a range, not a regression. `/stats` at 360 was clean on 2026-12-01.

**Re-measured 2026-12-02 after Step 6** (same method; 3 s load, 1.3 s per flip; 1280 / 360). No form-related rule fires on any page, including `/advanced-search`, `/customs` and `/settings`' public siblings. Counts are a range because the news feed, brand tiles and fonts load at different times (home was 4 L at 1280 on one run and 35 L on another; `/stats` 0 to 34): `/` 35 L, 36 D / 22 · plate target-size 14 (+2 L contrast) / 16 · VIN 12 / 12 · `/compare` 2 L / 2 L · `/stats` 34 / 34 · `/alarms` 7 / 14 · `/news` 50 L, 41 D / 50 L, 41 D · `/read/plates` 8 L, 4 D + target-size 2 / 6 L, 4 D + 2 · `/advanced-search` - / 2 L · `/customs` - / 0 to 5 L. All of it is contrast (Step 10) and target size (Step 9).

`/stats` was clean on 2026-12-01 at both widths and both themes (Lighthouse a11y 100 on 2026-11-05 agrees). Lighthouse 2026-12-01 (mobile snapshot, dark): `/read/plates` a11y 93 (color-contrast 4, link-in-text-block 1), plate result a11y 96 (label-content-name-mismatch 2, target-size 16); best practices, SEO and agentic browsing 100 on both.

What the nodes are (from the axe targets and the Lighthouse detail):

- **color-contrast**: home brand tiles (`span[title=BRAND]`, light theme only); `bg-surface/60 border-l-4` cards (home, news); news tag chips (`--tag` color-mix, light); article label chips (`--chip: var(--label-N)`, dark: 3.83 and 4.07 against 4.5) and the unselected `1234` plate-style toggle (4.42).
- **aria-hidden-focus**: VIN page, collapsed `grid-template-rows` sections (`pt-3 border-t mt-3`) are `aria-hidden` yet keep focusable children, so keyboard users tab into hidden content.
- **label-content-name-mismatch**: the plate link has `aria-label="ВН4399ЕМ"` but displays `UA ВН 4399 ЕМ`; the price chip (`cursor-help`) `aria-label` does not contain its visible text `~ € 2 800-3 900`.
- **aria-prohibited-attr**: `/alarms` rows carry an `aria-*` naming attribute on elements without a role: 27 nodes at 1280, 86 at 360 (the list renders differently).
- **target-size**: the photo-carousel dots on result pages are 14x14px with 4px gaps (12 to 16 nodes); one external link in the article.
- **landmarks**: `/compare` renders a second `<main>` (`.page-vt`) nested in the layout `<main>`; `/news` has two unnamed `nav`s; plate/VIN results have content outside any landmark (`.bottom-1`) and no `<h1>`.
- **link-in-text-block**: the `/read/vin` link in a list item is only colored (2.78:1 against the surrounding text, no underline), dark theme.

### 3.3 Lead verdicts (the original G-items)

| #   | Original lead                                 | Verdict                                  | Evidence / next                                                                                                                        | Priority change   |
| --- | --------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| G1  | No jsx-a11y / axe / Lighthouse gate           | **Confirmed**                            | Step 2                                                                                                                                 | unchanged P0      |
| G2  | No global `:focus-visible`, 12 `outline-none` | Not testable by axe, open                | Keyboard pass in Step 3                                                                                                                | unchanged P1      |
| G3  | No skip link                                  | Open (axe `bypass` passes)               | Passes only through the `<main>` landmark; a skip link is still cheap and expected                                                     | unchanged P1      |
| G4  | Modals unverified                             | Not testable by axe, open                | Needs a keyboard test per dialog (Step 4)                                                                                              | unchanged P1      |
| G5  | Route-change focus/announcement               | Not testable by axe, open                | Step 5                                                                                                                                 | unchanged P1      |
| G6  | Charts/maps text alternatives                 | **Not reproduced by axe**                | `/stats` 0 violations, but axe does not judge chart alternatives; re-scope after a manual check                                        | P2, lower in P2   |
| G7  | Forms, errors, `autocomplete`                 | **Not reproduced on tested pages**       | No label/autocomplete violation on search; sign-in, contact, customs, advanced search not audited (login needed)                       | P1 -> P2, re-test |
| G8  | Small text, reflow, wide tables               | Partly                                   | No reflow violation at 360; one `scrollable-region-focusable` on `/alarms` (360); zoom 200/400 not run                                 | unchanged P3      |
| G9  | Small hit areas                               | **Confirmed**                            | `target-size` 12 to 16 nodes on every result page (photo dots)                                                                         | P3 -> **P2**      |
| G10 | Moving content without pause                  | Fixed 2026-12-03 (ticker + header pause) | Step 8                                                                                                                                 | unchanged P2      |
| G11 | Contrast and `forced-colors`                  | **Confirmed (contrast)**                 | Real `color-contrast` failures on 6 of 9 pages (chips, brand tiles in light, news tags in light, cards); `forced-colors` untested      | P3 -> **P2**      |
| G12 | Foreign fragments without `lang`, noisy alt   | Not reproduced by axe                    | `valid-lang` and `image-alt` clean; whether a fragment needs `lang` is a judgment axe cannot make                                      | P2 -> P3          |
| G13 | 3D/360/AR/video fallbacks, iframe titles      | Not reached                              | Viewers open from modals; no `frame-title` violation on loaded pages                                                                   | unchanged P2      |
| G14 | `theme-color` fixed, viewport zoom            | **Not reproduced**                       | `meta-viewport` passes; `theme-color` is already switched per theme in `ui-store.ts` (`THEME_COLORS`), only the HTML default is static | drop to P4        |

New leads found by the baseline (no earlier G-item):

| #   | Finding                                                                                     | Criteria            | Where                                                               | Priority             |
| --- | ------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------- | -------------------- |
| N1  | `aria-hidden` collapsible sections keep focusable children (VIN result)                     | 4.1.2, 2.4.3 (A)    | collapsible `grid-template-rows` sections (`MobileCollapse` family) | **P1**               |
| N2  | Accessible name does not contain the visible label (plate link, price chip)                 | 2.5.3 (A)           | plate heading link, price estimate chip                             | **P1**               |
| N3  | `aria-*` naming attribute on role-less elements, 27 to 86 nodes                             | 4.1.2 (A)           | `/alarms` list                                                      | **P1**               |
| N4  | Nested/duplicate `<main>`, unnamed duplicate `nav`, no `<h1>` and content outside landmarks | 1.3.1, 2.4.1, 2.4.6 | `CompareRoute` (`.page-vt`), `/news` navs, result pages             | P1, fold into Step 3 |
| N5  | Link distinguished by color only in article lists                                           | 1.4.1 (A)           | `/read/*` list links                                                | P2 (cheap)           |
| N6  | Scrollable region not keyboard-focusable                                                    | 2.1.1 (A)           | `/alarms` tab strip (`.overflow-x-auto`, 360)                       | P2 (cheap)           |

## 4. Steps

Legend: size S/M/L; 🤖 = Claude can do alone, 👤 = needs the owner (screen readers, devices, decisions). Each step is independently shippable.

### Step 1 - Baseline audit (S, 🤖) - DONE 2026-12-01 (section 3)

- Run Lighthouse a11y (`mcp__chrome-devtools__lighthouse_audit`) and axe-core against a local `pnpm dev` on: `/` (search), a plate result, a VIN result, `/compare`, `/stats`,
  `/settings`, `/alarms`, `/news`, one `/read/*` article. Light, dark and blue themes; 360px and 1280px.
- Output: a table in this file (page x violation x node count) replacing section 3 guesses with facts. Tag each as confirmed/not reproduced.
- Done when: baseline table committed, G-items re-prioritised. **Done**; leftovers: a signed-in pass (`/settings`, `/profile`, `/login`, contact and customs forms), other accent colors and the `.blueprint` size drawings.

### Step 2 - Guard rails (S-M, 🤖) - DONE 2026-12-01 except the optional CI job

- Add `eslint-plugin-jsx-a11y` (pinned version, never `latest`; record the pin in `PLAN.md` "Version pins") to `eslint.config.mjs` for `apps/web`, `recommended` first,
  fix or locally disable with a reason. Respect the existing `target="_blank"` rule.
- Add `vitest-axe` (or `jest-axe` equivalent for the stack) with a small `a11y.test.tsx` helper; wire into 5 to 8 high-value component/route tests (`SearchField`,
  `ResultCard`, `ConfirmDialog`, `CompareTable`, `Layout`). Tests `await i18nReady`, never `import '@/i18n'`.
- Step 2b (promoted 2026-12-02, see below): Playwright+axe job for the key pages. Long CI shell goes to
  `infra/ci/<name>.sh` per CLAUDE_RULES; shellcheck covers it.
- Done when: lint + axe tests green in CI, new violations fail the build.
- **As built:** `eslint-plugin-jsx-a11y@6.10.2` `recommended` for `apps/web` (peer range stops at ESLint 9, see PLAN.md "Version pins"). `no-autofocus` is off (deliberate first-field focus; the
  policy belongs to Steps 4/5) and `label-has-associated-control` runs with `depth: 4` (labels built from nested `<span>{t(...)}</span>`). 11 overlay-dialog files (backdrop click +
  `stopPropagation`) are a **shrink-only** override block in `eslint.config.mjs`: Step 4 removes each file as it moves to the shared modal. 6 sites carry an inline disable with a reason
  (click only suppresses a parent action, delegated key handler, caption-less NHTSA video). `pnpm lint`: 0 errors.
- `src/test/axe.ts` (`expectNoA11yViolations`, vitest-axe `configureAxe`, WCAG 2.2 AA + best practice) with 5 `*.a11y.test.tsx` beside SearchField, ResultCard, ConfirmDialog, CompareTable and
  Layout, plus `src/test/axe.test.tsx` proving the helper fails on a violation. jsdom has no layout, so `color-contrast`, `region`, `landmark-*` and `page-has-heading-one` are off there and
  the tests **do not reproduce** the baseline's name-mismatch, target-size or landmark findings (they pass today). Those are guarded only by a real-browser job: **not built (optional Step 2b)**.
  Add the matching axe test when a step fixes something jsdom can see (N1 `aria-hidden-focus`, N3 `aria-prohibited-attr`).
- Test infra added: `vitest.config.ts` aliases `virtual:pwa-register/react` to `src/test/pwa-register-stub.ts` and defines `__APP_VERSION__` so `Layout` renders under jsdom.

### Step 2b - Browser axe in e2e, replaces manual runs (S-M, 🤖) - DONE 2026-12-02 (see "As built" at the end of this step)

Why: Steps 1-6 were measured by copying `axe.min.js` into `apps/web/public/` and injecting it by hand (fragile, risks shipping a 500 KB file, not repeatable, not in CI). `@axe-core/playwright` 4.14.1 is already pinned in `e2e/package.json` and `e2e/tests/a11y.spec.ts` already runs it (home + result page, light theme, serious/critical only, `BASELINE_GAPS` = `target-size`, `label-content-name-mismatch`).

- Extend the spec: pages from section 3 (home, plate, VIN, `/read/plates`, `/stats`, `/alarms`, compare, advanced search, login) x light/dark (flip `data-theme`, wait 1.2 s for colour transitions) x the mobile project (360px). Reuse the e2e fixtures (seed plate, CSP injection); `/alarms` upstream can 503, so mock or skip it.
- Print a per-rule node count per page and theme, so the section 3 table is re-measured with `pnpm e2e`; contrast counts at 360px vary with load timing (treat as a range, wait for fonts and images).
- Gate on all impacts, not only serious/critical; keep known gaps as a per-page, per-rule allow-list that shrinks as steps land (contrast gaps go away in Step 10, target-size in Step 9).
- Signed-in pages (`/settings`, `/profile`) need a test-only login; no dev login exists. Ask the owner (options: a test-only session cookie seeded in the e2e DB, or keep these manual).
- Done when: `pnpm e2e` prints the table and fails on a new violation; the temp-file method is dropped from 5a and the toolbox.
- **As built (2026-12-02, owner chose a seeded test session):** `e2e/tests/a11y.spec.ts` runs 12 pages (home, plate, VIN, `/read/plates`, `/stats`, `/alarms`, `/compare`, `/advanced-search`, `/customs`, `/login`, `/settings`, `/profile`) x light/dark x `chromium` (1280) and `mobile` (forced 360x800). One test per page prints `a11y <width> <page> <theme>: rule=nodes ...` and fails on any rule (all impacts, incl. best-practice) that is not in that page's `known` list: `color-contrast` everywhere (Step 10), `target-size` on plate, VIN and `/read/plates` (Step 9). Counts are printed, not asserted, so load timing cannot flake them. `/alarms` serves mocked `/api/alarms*` answers. Signed-in login: `apps/api/src/test/e2e-session.ts` upserts one user and one 30-day session with a fixed token into `carplates_test` (called by `e2e/scripts/start-server.ts` after the test-DB guard; no api change), `e2e/fixtures/auth.ts` sets the `carsua_sid` cookie, and the spec asserts the page was not redirected. **The e2e server serves `apps/web/dist`, so run `pnpm build` first**: a stale build showed N5 and N6 as still open. Seeded-DB counts differ from the real-DB table (home brand tiles and news chips are absent). Measured on a fresh build, identical in two runs (1280 / 360, light / dark): plate `target-size` 3 / 5, VIN 1 / 1, `/read/plates` contrast 8 L, 4 D (6 L at 360) + `target-size` 2, `/alarms` contrast 1 at 360 only, `/settings` 2 L, 1 D, `/profile` 2 L, 3 D; every other page clean.

### Step 3 - Focus visibility, skip link, landmarks (S, 🤖) - DONE 2026-12-01 (see "As built" below)

- One global `:focus-visible` ring token in `@theme` (3:1 against adjacent colors in all three themes, 2px offset); remove or replace each of the 12 `outline-none` uses
  with the token. Check focus is not hidden under sticky bars/headers (2.4.11): `scroll-padding` for the sticky header and compare tray.
- Skip link as first focusable element in `Layout.tsx` ("Skip to content" -> `<main id=...>`), visually hidden until focused, i18n key in all packs.
- Landmark audit: `nav` names (`aria-label` when more than one), `aside`, one `h1` per route, no skipped heading levels (`SectionHeader`, `CompareSectionHeading`).
- Tests: skip link is first tab stop; axe `region`/`landmark-*` rules pass.
- **As built (N1-N4 + Step 3):**
  - N1: `inert` next to every `aria-hidden` collapse (13 files; the rest already had it).
  - N2: the plate links lose their compact `aria-label` (the visible `ВН 4399 ЕМ` is the name); the price chip and compare chip labels start with their visible text; the race banner button loses its label.
  - N3: `role="img"` on the read-only `AlarmMap` and `StatsMap` shapes (they had `aria-label` and no role; `StatsMap` is what `/alarms` shows at 360px).
  - Focus: `--color-focus` (= `--color-primary`) and one `:focus-visible` rule in `@layer base`; the 9 text-field `outline-none` are removed (the 3 left are SVG shapes that stroke instead, and a programmatic-focus container); `scroll-padding` top 4.5rem and bottom 5rem.
  - Skip link first in `Layout` (`a11y.skipToContent`) to `<main id="main" tabIndex={-1}>`.
  - Landmarks: nested `<main>` on `/compare` and the 3 catalog routes + skeleton became `<div>`; `nav`s named (`a11y.siteMenu`, `footerLinks`, `pagination`); the background photo credit is a named `<aside>` (`a11y.photoCredit`); `SearchRoute` renders a `sr-only` `<h1>` once the visible title steps aside; `VinSection` h3 became h2 and `VinEuBaseline` h4 became h3 (the new h1 exposed the skipped level).
  - Tests: `CollapsedSection.a11y.test.tsx` (N1), `AlarmMap.a11y.test.tsx` (N3), a skip-link test in `Layout.a11y.test.tsx`. They were **not** run against the pre-fix code (a revert check was declined), so treat them as unproven regression guards.
- **Left over:** `SectionHeader` titles are not headings at all (section titles on plate/VIN results are missing from the heading outline; promote to h2 with the same classes); the header menu button has a hard-coded `aria-label="menu"`; the skip link was checked in a real browser with `focus()` and click (visible, moves focus to `<main>`), a full Tab walk is still manual; `BASELINE_GAPS` in `e2e/tests/a11y.spec.ts` still lists `label-content-name-mismatch`: remove it after an e2e run (needs the test DB).

### Step 4 - Modals and popovers (M, 🤖) - DONE 2026-12-02 (see "As built")

- Extract one shared behavior (focus trap, `inert` or `aria-modal` background, Escape, focus return to the trigger, scroll lock, `aria-labelledby`) used by all ~20 dialogs; model
  it on `ConfirmDialog`. Prefer native `<dialog>` + `showModal()` where the browser matrix allows (it gives trap and `inert` for free); keep React 19 ref-as-prop style, one
  component per file, a `use-dialog-actions.ts` hook for side effects.
- Same pass for `InfoPopover`, `FieldInfoButton`, menus (`ExportMenuButton`, `AccountMenu`, `FavoriteLabelsButton`, `LayersPanel`): `aria-expanded`, `aria-controls`, Escape,
  arrow keys where the pattern requires it.
- Embedded third-party `<iframe>`s keep `sandbox={EMBED_SANDBOX}` + `referrerPolicy` (CLAUDE_RULES) and get a `title`.
- Tests: per dialog, Tab stays inside, Escape closes, focus returns.
- **As built (owner chose native `<dialog>`):** `components/ui/Modal.tsx` + `use-dialog-actions.ts`. `showModal()` on mount, `close()` on unmount (focus returns), Escape = the `cancel` event (always `preventDefault`, React owns open state; only the topmost dialog gets it, so the zoom viewer over SharePhoto needs no special case), backdrop click closes only when the press also began on the backdrop, `[data-autofocus]` picks the initial focus, `dismissible={false}` while pending, `alert` gives `role="alertdialog"`. Still portaled to `body` (an `inert` or transformed ancestor would disable or contain it). Scroll lock is CSS `body:has(dialog[open])`. `test/setup.ts` polyfills `showModal`/`close` for jsdom, so the real trap and focus return are browser behaviour, not unit-tested: `Modal.test.tsx` covers name, autofocus, cancel, backdrop, pending, unmount. Migrated: ConfirmDialog, SignOut, DeleteAccount, Reauth, AuctionVinModal, TranslateDialog, MarketModal, MarketListModal (the `detailOpen` prop and `use-escape` use there are gone), LossesSection (shared-link modal), PhotoZoomDialog (`raised` prop gone), SharePhotoDialog. All 11 left the eslint override, which is deleted. `z-index` no longer matters inside the top layer.
  - Modal motion (2026-12-02): the panel (the dialog's child) fades and rises 0.5rem / scale .97 over 180 ms and `::backdrop` fades; `.modal-dialog` rules in `styles/global.css` (enter = `@starting-style`, exit = `data-closing`, individual `translate`/`scale` properties; `allow-discrete` was not needed because the dialog's own display is never transitioned, the hook holds the exit). `Modal motion="fade"` (PhotoZoomDialog) drops the scale. Exit: `useDialogActions.requestClose` (Escape, backdrop, any `[data-modal-close]` click) sets `data-closing`, waits for `transitionend` on the panel (400 ms timeout fallback), then calls the caller's `onClose`; with a 0 duration (`prefers-reduced-motion`, jsdom) it calls it at once. Callers unchanged except their dismiss buttons use `data-modal-close` instead of `onClick={onClose}`; a close the parent triggers itself (e.g. after a successful mutation) stays instant. Verified in Chrome: exit ~180 ms, Escape animates, reduced motion is instant. Tests: `Modal.test.tsx` "exit animation" (mocked `getComputedStyle`).
  - Popovers/menus: `InfoPopover` and `FieldInfoButton` got `aria-controls` and Escape also while only hover/focus-opened (WCAG 1.4.13). `ExportMenuButton` is a real menu now (focus into the first item, arrows/Home/End, Tab closes and returns, Escape/pick return focus, ArrowDown on the button opens). `FavoriteLabelsButton`: `aria-controls`, focus into the popover, Escape returns focus. `LoginButton` (AccountMenu) and `LayersButton`: `aria-controls`, Escape returns focus. Leftovers done 2026-12-02: key tests (`InfoPopover`, `ExportMenuButton`, `FieldInfoButton`, `FavoriteLabelsButton`, `LoginButton`, `LayersButton` `*.test.tsx`: aria-expanded/controls, Escape, focus return, arrows/Home/End/Tab) and a real-browser Tab walk (`e2e/tests/dialog-focus.spec.ts`, sign-out alertdialog, desktop project: Tab/Shift+Tab never reach a page element outside the dialog, Escape closes, focus returns to the opener). The walk found a real bug: React removes the portaled dialog before the effect cleanup runs, so `close()` no longer restored focus and it fell to `body`; `use-dialog-actions.ts` now remembers the opener and refocuses it when focus was lost. Still not done: the third-party `<iframe>` `title` check (Step 11) and the light-theme visual pass of the TranslateDialog bottom sheet and PhotoZoom over SharePhoto (needs real wiki/MOT data and a photo upload, not in the seeded DB).
  - Cheap follow-ups: `SectionHeader` title is an `h2`; header menu button uses `a11y.siteMenu`; N5 was the in-prose `text-primary` links on `/read/*` (all got `underline underline-offset-2`); N6 was `HistoryTable`'s scroller, not the tab strip (now a focusable named region).

### Step 5 - Route changes and live announcements (S-M, 🤖) - DONE 2026-12-02 (see "As built")

- On navigation: move focus to the route `h1` (or `<main tabIndex={-1}>`) and announce the new title through a single polite live region in `Layout`; skip on the initial load
  and on same-route param changes that keep the content.
- One shared `LiveAnnouncer` for search state ("Searching...", "Found: ...", "Not found", offline) instead of ad-hoc `role="status"` per component; keep existing
  skeleton `aria-busy` semantics. Errors use `role="alert"` only for user-blocking failures.
- Test: route change moves focus; announcer text is set once.
- **As built (owner decisions: focus `<main>`, keep focus in the search input, announce the page title):**
  - `hooks/useRouteFocus.ts` (called in `Layout`): on a pathname change it focuses `<main id="main" tabIndex={-1}>` (`preventScroll`; `Layout` already scrolls) and watches `<head>` for the `<title>` change, announcing the page part (`pageNameOf`) once, 300 ms after the last change, giving up after 4 s. Skipped: initial load, query/hash-only change, and search to search (`isSearchPath`: `/` and a single non-static, non-catalog segment, i.e. what `SearchRoute` renders). Catalog and lazy routes set the title late, hence the observer instead of a fixed read.
  - `store/announcer-store.ts` + `components/LiveAnnouncer.tsx`: one always-mounted `role="status"` `aria-live="polite"` `aria-atomic` `sr-only` region in `Layout`; every other message gets a trailing no-break space so a repeated text still changes. `announce(text)` works outside React.
  - `routes/use-search-announcement.ts` (called in `SearchRoute`): one message derived during render, announced when it changes: `a11y.found` ("Found: ВН4399ЕМ - FORD FOCUS (2011)"), `offline.notSaved`, `result.noResults`, `result.error`, `a11y.searching`. A cached plate skips "Searching". New keys `a11y.searching`, `a11y.found` in ua/ru/en (core).
  - Not changed: the skeletons keep `role="status"` + `aria-busy` (empty, announce nothing); `OfflineBanner`, `MaintenanceBanner`, `SyncBanner`, `PwaUpdatePrompt` and `PhotoThumbnail` (recognizing) keep their own `role="status"` (persistent banners, not search state); `role="alert"` stays only on failures.
  - Verified in Chrome: `/` to `/stats` focuses `main`, region reads "Statistics" once; a plate search keeps focus in the input and announces `Found: ...`, then `Searching for AA0000AA...`, then `Nothing found for "AA0000AA"`. Tests: `useRouteFocus.test.tsx`, `LiveAnnouncer.test.tsx`. Not verified with a screen reader (Step 12).

### Step 6 - Forms (S-M, 🤖) - DONE 2026-12-02 except the signed-in browser audit (see "As built")

- Every control has a visible label (placeholder is not a label), `autocomplete` tokens on email/name fields, errors linked with `aria-describedby` + `aria-invalid`, an error
  summary or focus-to-first-error on submit (3.3.1), and no re-entry of already-entered data (3.3.7).
- Plate/VIN input (`SearchField`): `inputMode`, `autocapitalize="characters"`, `spellcheck=false`, a hint that explains accepted formats and announces the normalization result
  ("Searching for `AA1234BB`"). Normalization logic stays in `@carplates/shared` `normalizePlate`; this is display only.
- Auth (`EmailSignInForm`, `ReauthDialog`, `DeleteAccountDialog`) and `ContactForm`: no cognitive-test-only steps (3.3.8), paste allowed.

- **As built (2026-12-02, owner chose: hint only, no visible label on the search bar):** the existing forms were already labelled (`label htmlFor`, `autocomplete` on email/name/one-time-code), so the work was error and hint linking. `SearchField`: `aria-describedby` to an `sr-only` `search.hint` (formats, ua/ru/en), `autoCapitalize="characters"`, `autoCorrect="off"`, `spellCheck={false}`, `enterKeyHint="search"`; `inputMode` stays default because plates mix letters and digits; the normalization result is already announced by `useSearchAnnouncement` (Step 5). `EmailSignInForm`, `ReauthDialog`, `ContactForm`: `aria-invalid` + `aria-describedby` pointing at the `role="alert"` error (ids `email-send-error`, `email-code-error`, `reauth-error`, `contact-links-error`, `contact-form-error`), the account-email hint is linked. `CustomsCalculator`: value hints linked, `autoComplete="off"` on the numeric fields. `AdvancedSearchRoute`: year-from/to `aria-invalid` + described error, brand/model length hints linked. `StatsTable` filter got an `aria-label`. A scan of every `input`/`select`/`textarea` in `apps/web` found no other control without a label (the `BackgroundDevPanelRow` range is dev-only). Tests: `SearchField.a11y.test.tsx` (hint, attributes), `ContactForm.test.tsx` (hint link, invalid links, axe).
  - Not done: **focus-to-first-error / error summary** is not needed where submit is disabled until valid (sign-in, contact, reauth: one server error at a time, announced by `role="alert"`); revisit if a form with several simultaneous errors appears. **Signed-in audit (Step 6b, done 2026-12-02, owner signed in manually in the DevTools Chrome):** `/settings` (appearance + labels tabs), `/profile`, 1280 and 360px, dark + light: only `color-contrast` (settings 2-9 nodes, profile 2-3), carried to Step 10; no label, name or focus findings. `/login` redirects when signed in, so it stays code-reviewed.

### Step 7 - Charts, maps, data tables (L, 🤖, split per feature) - PART 1 DONE 2026-12-03 (see "As built"), maps/tables/chips open

Pattern for each chart/map (start with the shared `charts/*`, `RankBars`, `BarList`, then maps and compare):

- A text alternative: `role="img"` + `aria-label` summary **and** a "View data as table" disclosure with the real numbers (reuse the data already in the component).
- No color-only encoding: add labels, patterns or markers; marks and borders reach 3:1; legends are text.
- Interactive regions/points (`StatsMap`, `RegionMap`, `HazardMap`, `AlarmMap`, `FleetScatter`): reachable and operable by keyboard (roving `tabindex`, arrow keys, Enter), visible focus, tooltip content also available on focus.
- Real `<table>` markup for tabular data: `<caption>`, `<th scope>`, sortable headers as buttons with `aria-sort` (`CompareTable`, `FitTable`, `WantedStatsTable`, history tables).
- Safety stars, status chips, risk flags: expose the value as text (`SafetyStarsChip`, `WantedChip`, `RegionAlarmChip`, `CO2Badge`).
- Mind offline/PWA contracts (CLAUDE.md): a11y-only changes do not touch `schemas.ts`.
- Ship per feature (maps first, then compare, then stats), each with an axe test.

As built (part 1, 2026-12-03): shared `components/charts/DataTableDisclosure.tsx` (collapsed `<details>` "View data as a table", real `<table>` with `<caption>`, `th scope` column and row headers, labelled focusable scroll region; renders nothing without rows; keys `a11y.viewDataTable`, `a11y.data*`, `a11y.regionDataCaption` in en/ru/ua). Wired into `StatsMap` (region/value table, plus the top-marker column with logos; hidden in quiz mode because it would give the answers away), `ColumnChart` (builds the table from its columns: item label + tooltip text, so it covers MonthlyTrend, WantedYearChart, road-safety TimeSection and the other consumers), `RhythmChart`, `FleetScatter`, `ValueLineChart`. `BarList` already pairs label and text value: no change. Tests: `DataTableDisclosure.test.tsx`, `StatsMap.a11y.test.tsx`, `ColumnChart.a11y.test.tsx`; a11y.spec 117 passed on chromium (a collapsed `<details>` is not measured by axe, the unit tests cover the open markup). **Open in Step 7:** `AlarmMap` / `AlarmBackground` / `HazardMap` / `RegionMap` (table + keyboard regions, roving tabindex), `MotFailChart`, `StockChart`, `ValueByAgeChart`, table semantics review (`CompareTable`, `FitTable`, `WantedStatsTable`, history tables, sortable headers with `aria-sort`), status chips as text (`SafetyStarsChip`, `WantedChip`, `RegionAlarmChip`, `CO2Badge`), a no-color-only pass.

### Fast loop (do this instead of the full suite)

While editing: `pnpm format`, lint, tsc, vitest, plus one page: `pnpm e2e:fast a11y -g <page>` (chromium, no retries, seconds once built; rebuild with `pnpm build` only after `apps/web` changed). Components with ARIA/name/role/`lang` fixes get a `vitest-axe` test (about 1 s, no browser). One full `pnpm build && pnpm e2e:a11y` (both projects) per finished step. CI (`a11y.yml`) runs the same job with `E2E_WORKERS=3` on the free 4-vCPU runner (15m 52s down to about 9-11m; set it to 2 if the repo goes private).

Touch hit areas (`pointer-coarse:after:-inset-*` on `InfoPopover`, `ChipChevronButton`, `CopyButton`) overshoot the button invisibly, and an overshoot wider than `main`'s 8px side padding widens the page (a CI-only `/stats` 320px reflow failure, 2026-12-03: wider fallback fonts put the "?" at a line end). Keep the horizontal overshoot at `-inset-x-2` (8px); the reflow spec now names the leaf element (boxes, `scrollWidth` > `clientWidth`, text nodes past the edge).

### Step 8 - Motion and moving content (S, 🤖) - DONE 2026-12-03 (pause controls), game/quiz and card tilt checks open

As built: `NewsTicker` has its own Pause/Play button (local state, starts paused under reduced motion; paused = static scrollable row via `.news-marquee[data-paused]`). A global header `MotionPauseButton` (shown only while `useBackgroundMoves()`: rotating photos or any live layer) drives `store/motion-store.ts` (`paused`, not persisted, starts true under reduced motion): it stops the photo rotation in `BackgroundPhotos`, unmounts the map/stream iframes in `LiveBackground` and drops the `.alarm-pulse` class in `AlarmBackground` / `AlarmMap` (each reads the store; no `<html>` attribute bridge). Both announce through `announce()`; keys `a11y.motion*` / `a11y.ticker*` in en/ru/ua.

- Pause/stop/hide control for the news ticker/marquee, hero carousel autoplay and live backgrounds (2.2.2); under `prefers-reduced-motion` they start paused or static, not
  just shortened. `.news-marquee` keeps `:focus-within` pause; add hover pause and a visible button.
- Game (`/race`) and quizzes: keyboard-playable or documented as not (`RaceControlsHelp`); nothing flashes more than 3 times a second (2.3.1).
- Card tilt (`CardTiltToggle`) stays opt-in; confirm it is off under reduced motion.

### Step 9 - Zoom, reflow, text spacing, target size (M, 🤖) - DONE 2026-12-02 (see "As built"), only the optional 44px touch size is open

- Replace fixed `px` font sizes under 12px with `rem`; test at 200% and 400% zoom and at 320px width: no horizontal page scroll except inside data tables/maps (2.x 1.4.10).
- Text-spacing override test (1.4.12: line height 1.5, letter 0.12em, word 0.16em, paragraph 2em): no clipped or overlapping text in chips, cards, tables.
- Hit areas at least 24x24 CSS px (2.5.8), 44px on touch for primary actions (`ChipChevronButton`, `CopyButton`, `InfoPopover`, `ScrollButtons`, `RaceTouchButton`). Use padding
  or a pseudo-element hit area, not a bigger visual.
- Drag/gesture features get a single-pointer alternative (2.5.7): `PhotoBlurEditor`, carousel swipe (arrows/dots exist), map pan/zoom (buttons exist).
- Confirm viewport meta allows zoom; make `theme-color` follow the theme (`media` variants or set from `ui-store`).
- **As built, rest of Step 9 (2026-12-02):** all `text-[10px]` / `text-[11px]` are now `text-[0.625rem]` / `text-[0.6875rem]` (22 files); kept in px on purpose: the 9px "UA" strip in `UaPlateBadge` / `PlateSample` and the digit in the `size-4` circle of `VinCarSchematic` (fixed-size graphics). Viewport meta allows zoom and `theme-color` already follows the theme (`ui-store.ts`). New spec `e2e/tests/reflow.spec.ts`: 11 seeded pages at 320px, with and without the 1.4.12 overrides, no horizontal page scroll (all clean). A temp probe for text clipped inside cards found two real overflows under text spacing, fixed in `ResultCard`: the plate row now `flex-wrap`, the VIN row value wraps (`flex-wrap justify-end`, `overflow-wrap:anywhere`); what remains is decorative glow layers. 2.5.7 needs no code: `PhotoBlurEditor` a tap stamps one dab (pointer down/up without move), the compare split has a range input, the photo viewer has zoom/prev/next buttons, the carousel has arrows and dots, the alarm map has zoom buttons. The optional 44px touch size was done later (2026-12-02, owner chose the pseudo-element hit area): `ChipChevronButton`, `CopyButton`, `InfoPopover` ("?" trigger and close button) carry `pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5|3 pointer-coarse:after:content-[""]` (24px / 20px box grown to 44px on coarse pointers, visual unchanged, axe does not see it); `ScrollButtons` (`size-11`) and `RaceTouchButton` (`clamp(2.75rem, ...)`) were already 44px. A custom `triggerClassName` on `InfoPopover` does not get the hit area. Not done: a visual look at 200% browser zoom (the 320px check covers the same reflow).
- **As built, target size (2026-12-02):** re-measured plate 3 / 5, VIN 1, `/read/plates` 2 (1280 / 360). Fixed with real box size, because axe does not count pseudo-element hit areas: `CopyButton` `min-h-6 min-w-6` (icon centred), `ChipChevronButton` `size-6`, `RegionLabel` `min-h-6 min-w-6`, the WikiHeroImage "Update photo" button `min-h-6`, the `/read/plates` source links `inline-block py-1`. `TARGET` is gone from every `known` list in `a11y.spec.ts` (all lists empty, 24 e2e tests pass). Not done: the 44px touch size for primary actions (`ChipChevronButton`, `CopyButton`, `InfoPopover`, `ScrollButtons`, `RaceTouchButton`) is AAA-style guidance, left for the owner to decide.

### Step 10 - Contrast, high-contrast and forced colors (M, 🤖) - PARTLY DONE 2026-12-02 (text contrast on the seeded pages, see "As built")

- Compute every text/background and UI-component token pair in light, dark and blue themes with a script (Node/`tsx` one-off; no Python on this machine): text 4.5:1
  (3:1 large), UI components and focus 3:1. Fix tokens in `@theme`, not component by component.
- Check text over `BackgroundPhotos`, `LiveBackground`, `AlarmBackground`, wiki hero image and recolored photos: add a scrim or solid chip background where it fails.
- Add `@media (prefers-contrast: more)` (stronger borders and muted text) and `@media (forced-colors: active)` (system colors, keep borders/icons via `currentColor`,
  `forced-color-adjust` only where necessary). Per the project memory, HDR/oklch colors keep an sRGB fallback; contrast is checked on the fallback.
- Color is never the only status carrier (also G6).
- **Token-pair script (2026-12-02):** `pnpm --filter @carplates/scripts a11y:contrast` (`scripts/src/a11y-token-contrast.ts`) reads the sRGB fallback tokens of `global.css` and checks 13 pairs (fg / muted / primary link text / `primary-fg` on primary / `primary-text` on its tint / focus ring) in light and dark for blue and the five picker accents; exit 1 on a miss. First run found one miss: light orange accent as link text on `--color-surface` 4.40:1, fixed by darkening it (`hsl(24 90% 38%)`, P3 `oklch(0.54 0.18 50)`); all 12 theme x accent combinations pass. Still open in Step 10: scrims over photos, `prefers-contrast: more`, `forced-colors`, real-registry pages (home brand tiles, `/news`).
- **As built, prefers-contrast / forced-colors / photo credit (2026-12-02):** `global.css` got `@media (prefers-contrast: more)` (`--color-border` to 3:1 on bg in light and dark, `--color-muted` = `--color-fg`) and `@media (forced-colors: active)` (focus ring in `Highlight`, an inset `Highlight` outline on `aria-pressed` / `aria-selected` / `aria-current` since `ring-*` and background-only state vanish, a `CanvasText` border on `.modal-dialog`). The background photo credit (`BackgroundPhotos`, was `text-white/50` at 10px straight on the photo) now sits on a `bg-black/70` chip. Photo backgrounds already carry a theme-colored overlay (default 50 %, user-adjustable) and `GameTile` has a black/70 gradient under its title, so no new scrim. Verified: lint 0 errors, 1082 unit tests, 73 e2e. **Not verified (needs a real browser with the OS setting / DevTools emulation):** the two media blocks have no automated check. **Real-registry run (2026-12-02, dev server on the real DB, axe 4.14.1 injected with `bypassCSP`, 1280 / 360 x light / dark):** home brand tiles clean; `/news` had 4-10 `color-contrast` nodes, all the source host in `NewsCard` painted in the raw hue `var(--tag)` (3.4-4.4:1); now `color-mix(in srgb, var(--tag) 65%, var(--color-fg))`, re-run clean on both pages in all 4 combos. **Still open:** a decision whether a user may drop the photo overlay to 0 (text then sits on the raw photo).
- **As built, overlay floor + wider axe coverage (2026-12-02):** owner chose to enforce a floor: `OVERLAY_MIN_PERCENT = 50` in `lib/background-controls.ts` (the default; slider 50-100, the overlay checkbox is locked via `locked: true`, `BackgroundPhotos` renders `max(saved, 50)` so old settings and presets are covered). Measured (page bg mixed over a grey photo): 4.5:1 for `--color-fg` needs 50 % on a black photo in light theme and 61 % on a white one in dark theme; `--color-muted` needs 75-88 % in the worst case, so no floor guarantees it (muted on very dark photos in light theme is a known gap; default filters darken photos to <= mid grey). Coverage: `a11y.spec.ts` PAGES grew from 12 to 41 (all clean now); `a11y-extra.spec.ts` = 5 accents x 4 pages x light/dark and 7 open overlays. Findings fixed: in-page TOC links and customs example links 24px (`inline-block py-1`), `/play` external tiles (`label-content-name-mismatch`: no `aria-label`, an `sr-only` "opens in a new tab" inside the link), `/read/vin` photos `alt=""` (`image-redundant-alt`), `scrollable-region-focusable` on `LegalTable`, `FitTable`, `SegmentsTable` (`role=region`, `tabIndex=0`, labelled, lint disabled with reason like `HistoryTable`), `/read` topic chip hue mix 65 to 50 % (light), `ScrollButtons` wrapped in a labelled `aside` (the floating share/feedback links were outside any landmark). The open InfoPopover is a `role=tooltip` portal in `<body>`, so that one test skips `region`. Not covered: modals that need data (photo zoom, MOT car, crash video), `/news` and live-data pages (real-registry method only), `/auctions`, `/fuel`, `/safety`, `/wanted`, `/road-safety`, `/cars/:make/:model`.
- **As built (2026-12-02, owner chose the token route for all four):** measured before (seeded DB, 1280 / 360, light / dark): /read/plates 8 L, 4 D (6 L at 360), /settings 2 L, 1 D, /profile 2 L, 3 D, /alarms 1 at 360 only; after: 0 everywhere, two runs, and `color-contrast` is out of every `known` list in `a11y.spec.ts` (it now gates). Changes: (1) `--color-muted` light 46% to 40% lightness, dark 62% to 68% (it failed on the pressed/hover row fill and `border/30` panels at 3.6-4.3:1); (2) new `--color-primary-text` (primary mixed 20% toward `--color-fg`) for accent text on its own 10-20% tint: 34 lines in 32 files (tabs, chips, ratings badges, sidebar active row); (3) `text-white` on `bg-primary` became `text-primary-fg` (dark theme: white on #5593f7 was 3.04:1), 21 files plus 7 `bg-primary` utility users; (4) `text-red-600` got `dark:text-red-400` (42 lines, 27 files; red-600 on the dark surface was 3.49:1); `/read` topic chips mix their hue 65% with `--color-fg`; `SegmentExplainer` no longer dims unpressed segments with `opacity-70` (the dim cut text to 2.6-3.5:1; the ring and lift mark the pressed one) and amber went to 800. **Not done:** the real-registry pages (home brand tiles, `/news` chips) were not measured; the accent picker (green, orange, red, violet, neutral) and the blue theme were not run through a contrast script (the plan's token-pair script is still open); wide-gamut (P3) values were not checked; photo/background scrims, `prefers-contrast: more` and `forced-colors` are untouched; non-text contrast (1.4.11) is not gated by axe.

### Step 11 - Language, images and media (S-M, 🤖)

- `lang` attribute on inline fragments in another language: ru/en review and video links (`ReviewLinks`, `VideoReviews`), `BrandPronounce*` captions, `LangBadge` text.
  Map UI language codes to BCP 47 with the existing `HTML_LANG` table; `ua` is `uk`.
- Alt policy: informative photos (vehicle, wiki hero, auction lots) get meaningful alt from existing data (make/model/year/plate); flags, brand logos beside a visible name,
  separators and background art get `alt=""` or `aria-hidden`. Add a lint/test for `<img>` without `alt`.
- Video/3D/360/AR: text fallback or still image with description, controls labelled, `title` on every iframe; YouTube embeds link to the source. Speech/audio
  (`BrandSpeech`, `BrandAudio`) show a text transcript or the spoken text.

### Step 12 - Manual assistive-tech pass and sign-off (M, 👤 + 🤖)

- Owner: NVDA + Firefox/Chrome (Windows), VoiceOver + Safari (iOS), TalkBack (Android) on: search, plate result, compare, one modal, one chart table, sign-in.
  Keyboard-only run of the same flows, with no mouse.
- Record results as a short "what was tested, what fails" table here; open a follow-up per failure.
- Publish an accessibility statement section (About or Legal): conformance target, known gaps, contact (`/discuss` link); i18n in all packs; log in the release notes.

## 5. Priorities, order, dependencies and effort

Priority rule: WCAG level A failures and keyboard/screen-reader blockers first, then AA visual, then polish. **Re-ranked 2026-12-01 from the Step 1 baseline** (what moved and why is in section 3.3).

| Priority | Steps (in build order)                                                                                                                                               | Why                                                                                                                                                                |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **P0**   | 1 baseline, 2 guard rails (**done**; optional 2b browser CI job)                                                                                                     | Facts first; lint + axe stop regressions, everything after is verified by them                                                                                     |
| **P1**   | **N1-N3 quick fixes (new, S)**, 3 focus/skip link + landmark fixes (N4), 4 modals, 5 route announce                                                                  | Measured level A failures first: hidden-but-focusable sections (N1), name vs visible label (N2), `aria-*` on role-less nodes (N3); then 2.1.2, 2.4.1, 2.4.3, 2.4.7 |
| **P2**   | 6 forms (re-test signed in), 10 contrast (**promoted**: real failures on 6 of 9 pages), 9 target size (**promoted**: photo dots), 8 motion, 7 charts/maps/tables (L) | Level A items are cheap, so go early; Step 7 is largest; `/stats` is axe-clean, so chart work is scoped by manual review, not by axe                               |
| **P3**   | 9 zoom/reflow/text spacing (target size moved to P2), 11 lang/alt/media (**lowered**: axe sees nothing), `forced-colors` and `prefers-contrast` from 10              | AA visual and polish; no reflow violation at 360px was found                                                                                                       |
| **P4**   | 12 manual assistive-tech pass + statement                                                                                                                            | Owner-only (👤); last, and again after any large redesign                                                                                                          |

Notes: Steps 8 to 11 are independent of each other; Step 3 should precede Step 4 (the shared dialog reuses the focus token). Step 6 is demoted only because the tested pages have no form violation; the sign-in, contact, customs and profile forms were not reachable without a session, so re-audit them before closing it. G14 (`theme-color`) is dropped to P4: the store already switches it per theme.

Rough effort: S about 0.5 day, M about 1 to 2 days, L about 3 to 5 days. Total about 2 to 3 weeks of part-time work if done in full; steps 1 to 6 alone cover the largest risk.

## 5a. Next session handoff

Done: Steps 1-6, 6b, 2b, N1-N6 and the modal enter/exit animation (2026-12-01/02). Later 2026-12-02: Step 4 leftovers (key tests, `dialog-focus.spec.ts`, focus-return fix) and Step 10 text contrast on the seeded pages (see its "As built"; `color-contrast` now gates in e2e). Next: Step 9 (target size: plate 3/5, VIN 1/1, `/read/plates` 2), the rest of Step 10 (token-pair script incl. accents and blue theme, real-registry pages, scrims, `prefers-contrast`, `forced-colors`), and the owner-only manual visual pass of the TranslateDialog bottom sheet and PhotoZoom over SharePhoto. Step 2b (browser axe in e2e, seeded signed-in session) is built, see its "As built"; it is not committed (new: `apps/api/src/test/e2e-session.ts`, `e2e/fixtures/auth.ts`; changed: `e2e/tests/a11y.spec.ts`, `e2e/scripts/start-server.ts`, docs). Check `git status` first. Next: (a) the cheap Step 4 leftovers (unit tests for the popover/menu keys of ExportMenuButton, InfoPopover, FieldInfoButton, FavoriteLabelsButton, LoginButton, LayersButton; a real-browser Tab walk of the dialogs; a light-theme pass of the TranslateDialog bottom sheet and PhotoZoom over SharePhoto), then (b) ask the owner: Step 10 (contrast, recommended: the biggest remaining count, incl. `/settings` and `/profile`, now guarded by e2e) or Step 9 (target size). Open idea, ask the owner: per-page count ceilings in `a11y.spec.ts` so an allowed rule cannot get worse. Work in batches of 20-30 files. **Later 2026-12-02 (2):** Step 9 target size done (`target-size` out of every `known` list; all lists empty) and the Step 10 token-pair script `pnpm --filter @carplates/scripts a11y:contrast` (orange accent darkened). **Later 2026-12-02 (3):** Step 9 done except the optional 44px touch size (rem text, `e2e/tests/reflow.spec.ts`, ResultCard plate/VIN row wrap, 2.5.7 needs no code; see Step 9 "As built"). **Later 2026-12-02 (4):** the optional 44px touch size is done (pseudo-element hit area on coarse pointers for `ChipChevronButton`, `CopyButton`, `InfoPopover`; `ScrollButtons` / `RaceTouchButton` were already 44px; see Step 9 "As built"); uncommitted. Next: ask the owner between (b) rest of Step 10 (scrims over photos, `prefers-contrast: more`, `forced-colors`, real-registry pages) and (c) wider axe coverage (more routes, open modals/popovers, other accents); the manual 200% zoom look and the TranslateDialog / PhotoZoom visual pass are the owner's. **Later 2026-12-02 (5):** owner chose (b); done: `prefers-contrast: more`, `forced-colors`, photo credit chip (committed `b2622f2d`), real-registry axe run (home clean, `/news` host text fixed in `NewsCard`; uncommitted); see Step 10 "As built". **Later 2026-12-02 (6):** overlay floor (50 %) and wider axe coverage done (see Step 10 "As built, overlay floor"); uncommitted. Left: owner check of the two media blocks in a real browser (OS setting or DevTools emulation), then (c) wider axe coverage.
Step 4 decision: native `<dialog>`. Re-run the Step 1 baseline after each step with the same method (section 3.1) and update the table.
Measuring (2026-12-02): `pnpm build` then `pnpm e2e` (spec `a11y.spec.ts`) prints the section 3 table on the seeded test DB; the manual method below is only for the real-registry DB (brand tiles, news chips). Old measuring tips (2026-12-01): serve axe by copying `node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js` to a temp file in `apps/web/public/` (delete it after) and inject it with a `<script>`; use `emulate` with `360x800x2,mobile,touch` (a resized window is clamped to 500px); wait 3 s after load and 1.2 s after each theme flip, or colour transitions show phantom contrast failures. Do not put backticks in `node -e "..."` doc edits (the shell eats them): write a script file instead.
Modal enter/exit animation: done (see Step 4 "Modal motion"); Step 8 only needs to re-check it under `prefers-reduced-motion`.
Prompt to start a new session:

> Continue the WCAG 2.2 AA work in carplates-v2 (follow CLAUDE.md and CLAUDE_RULES.md). Read `docs/accessibility-plan.md` (sections 4, 5, 5a; Step 7 "As built"; Step 10 "As built"; Step 8 "As built"; Step 11 bullets) and the "Accessibility" block in `PLAN.md`. State (2026-12-03): Steps 1-6, 6b, 2b, 8 (pause controls; the `data-motion-paused` bridge is replaced by a per-component class), 9, 10, N1-N6, modal animation, photo overlay floor (50 %), wider axe coverage are done. Step 7 part 1 is done and may be uncommitted: shared `DataTableDisclosure` wired into `StatsMap`, `ColumnChart`, `RhythmChart`, `FleetScatter`, `ValueLineChart` (a11y.spec 117 passed, chromium). Check `git status` first; `SearchRoute.tsx` may hold the owner's unrelated work in progress (do not touch it, its `tsc` unused-variable errors are not yours). The mobile project and the full `pnpm e2e` were not re-run after Steps 8 and 7. Measuring: `pnpm build && pnpm e2e` (or `pnpm e2e:a11y`; the e2e server serves `apps/web/dist`, rebuild first; a11y prints `a11y <width> <page> <theme>: rule=nodes` on the seeded `carplates_test` DB, every known list is empty so any axe rule fails; for node selectors copy a spec to a temp `tmp-*.spec.ts` that prints `n.target`, delete it after; long runs go to the background, wait with Monitor on the Playwright summary line). Real-registry pages (`/news`, live-data pages): a temp `e2e/tmp-*.mjs` Playwright script against the running dev server (localhost:5173, real DB, read-only), `bypassCSP: true`, `axe.min.js` from `node_modules/.pnpm/axe-core@4.14.1/...` via `addScriptTag({ path })`, wait 3.5 s, delete it after. Token contrast: `pnpm --filter @carplates/scripts a11y:contrast`. Do not read `.env` files or write to any DB other than the e2e seed without my explicit OK. Task: continue Step 7 part 2 (ask me only if a design choice is non-obvious): (1) maps: `AlarmMap` / `AlarmBackground` / `HazardMap` / `RegionMap` get a text alternative (reuse `DataTableDisclosure`, not in quiz or decorative background use) and keyboard-operable regions (roving tabindex, arrows, Enter, tooltip on focus); (2) `MotFailChart`, `StockChart`, `ValueByAgeChart` tables; (3) table semantics review (`CompareTable`, `FitTable`, `WantedStatsTable`, history tables, `aria-sort` buttons); (4) status chips as text (`SafetyStarsChip`, `WantedChip`, `RegionAlarmChip`, `CO2Badge`) and a no-color-only pass. Then Step 11, Step 8 leftovers (`/race` and quiz keyboard + 3-flashes check, card tilt off under reduced motion), and the axe coverage gaps (`/news`, `/auctions`, `/fuel`, `/safety`, `/wanted`, `/road-safety`, `/cars/:make/:model` plus PhotoZoom, MotCar, CrashVideo, TranslateDialog; need mocks like `mockAlarms` or the real-registry method). Mine, do not do: real-browser check of the `prefers-contrast` and `forced-colors` blocks; TranslateDialog bottom sheet / PhotoZoom over SharePhoto visual pass; the 200 % zoom look. Known gaps to keep documented: muted text on very dark photos in light theme can miss 4.5:1 under the 50 % overlay floor; the open `InfoPopover` test skips axe `region` (portalled `role=tooltip`). Conventions: new modal dismiss buttons use `data-modal-close`; announce through `announce()` from `@/store/announcer-store`; accent text on its own tint = `text-primary-text`, text on `bg-primary` = `text-primary-fg`; a raw per-item hue as text = `color-mix(in srgb, <hue> 50%, var(--color-fg))`; scroll containers get `role=region` + `tabIndex={0}` + a label (+ the jsx-a11y disable comment as in `HistoryTable`); axe ignores pseudo-element hit areas, so size targets with the real box; `a11y.*` i18n keys exist only in en/ru/ua; UI text uses "-", not an em dash. Rules: edit components in batches of 30 or fewer, running `pnpm format`, lint, tsc and vitest between batches; no python (Node script file, no backticks in `node -e`, write template literals with Edit); `git checkout` is denied (revert with Edit); do not commit, suggest a commit message at the end (no Co-Authored-By).

## 6. Verification toolbox

- `mcp__chrome-devtools__lighthouse_audit` and `take_snapshot` (accessibility tree) for quick checks; axe-core in tests for regressions.
- Keyboard: Tab / Shift+Tab / Esc / arrows on every flow; no focus loss after dialogs close.
- Zoom 200% and 400%, 320px width, text-spacing bookmarklet, Windows forced-colors (Edge "Contrast themes"), `prefers-reduced-motion` emulation (devtools `emulate`).
- Contrast script over the `@theme` tokens (Step 10) run in CI so token edits cannot regress.

## 7. Open decisions for the owner

- Target level: AA only (recommended) or AA plus selected AAA (e.g. 2.3.3 animation, 1.4.6 enhanced contrast for body text).
- Native `<dialog>` vs a small custom trap for the shared modal (browser support floor, Telegram in-app browser behavior - see `public/telegram-frame.html`).
- Whether to publish an accessibility statement and who is the contact (Step 12).
- Whether the Lighthouse/axe CI job should block merges or only report at first.

## 8. Related docs

`PLAN.md` "Accessibility (WCAG 2.2 AA)" (checkboxes) · `docs/checklists.md` (new route/endpoint, `LazySection`, docs after a feature) ·
`docs/features-reference.md` (read the matching section before touching a feature, "Language dictionaries" before adding i18n keys) · `CLAUDE_RULES.md`
(component and React Compiler rules) · `docs/security-wiki.md` (similar step format; CSP and sandbox rules the embeds must keep).
