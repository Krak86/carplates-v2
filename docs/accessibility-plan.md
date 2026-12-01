# Accessibility (WCAG 2.2 AA) - audit leads and step plan

Status 2026-11-30: **plan only, nothing built.** Linked from `PLAN.md` "Accessibility (WCAG 2.2 AA)".

## 1. Context and method

The findings below come from a **static scan of `apps/web`** (grep of `aria-*`, roles, CSS media queries, focus styles, dialogs, lint config) on 2026-11-30.
No browser, axe or screen reader was run, so every item is a **lead to confirm**, not a proven defect. Step 1 produces the real baseline; the rest of the plan is ordered so
that later steps can be re-scoped by that baseline.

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

## 3. Gaps (leads to confirm), by WCAG criterion

| #   | Lead                                                                                                                                                                     | Criteria                    | Where to look                                                                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | No `eslint-plugin-jsx-a11y`, no axe/vitest-axe/Playwright-axe, no Lighthouse a11y gate in CI                                                                             | process                     | `eslint.config.mjs`, `.github/workflows/`                                                                                                                                                                                                                                                                                                |
| G2  | No global `:focus-visible` rule (one `:focus-within` match in `global.css`); only about 6 files use `focus-visible:`/`focus:ring`; 12 files use `outline-none`           | 2.4.7, 2.4.11, 1.4.11       | `global.css`, the 12 `outline-none` files                                                                                                                                                                                                                                                                                                |
| G3  | No skip link before the sidebar/`<main>`                                                                                                                                 | 2.4.1                       | `Layout.tsx`, `Sidebar.tsx`                                                                                                                                                                                                                                                                                                              |
| G4  | About 38 files render modals; only `ConfirmDialog` is confirmed to trap/handle Escape. Others unverified: focus trap, `inert` background, focus return, accessible name  | 2.1.2, 2.4.3, 4.1.2         | `YouTubeModal`, `Model360Modal`, `Model3dModal`, `MarketModal`, `MarketListModal`, `PhotoZoomDialog`, `SharePhotoDialog`, `TranslateDialog`, `ArCameraDialog`, `CameraCaptureDialog`, `AuctionVinModal`, `CrashVideoModal`, `MotCarModal`, `RaceGameModal`, `ExternalGameModal`, `Showroom*Modal`, `ReauthDialog`, `DeleteAccountDialog` |
| G5  | SPA route change: title updates, but focus/announcement on navigation is unconfirmed                                                                                     | 2.4.3, 4.1.3                | `RouteProgress.tsx`, `useDocumentTitle.ts`, router root                                                                                                                                                                                                                                                                                  |
| G6  | Charts and maps without confirmed text alternatives; color-only encoding; pointer-only map regions/scatter points                                                        | 1.1.1, 1.4.1, 1.4.11, 2.1.1 | `StatsMap`, `RegionMap`, `HazardMap`, `AlarmMap`, `FleetScatter`, `RhythmChart`, `MotFailChart`, `MotSparkline`, `StockChart`, `ValueLineChart`, `ValueByAgeChart`, `UaAuctionChart`, `compare/CompareRadars                                                                                                                             | CompareCurves | CompareRanges`, `charts/*`, `RankBars`, `WantedYearChart` |
| G7  | Search results/errors announce inconsistently; form errors may not be tied with `aria-describedby`/`aria-invalid`; `autocomplete` unverified                             | 3.3.1, 3.3.2, 3.3.7, 4.1.3  | `SearchField`, `EmailSignInForm`, `ContactForm`, `CustomsCalculator`, `AdvancedSearchRoute`, `LoadErrorMessage`, banners                                                                                                                                                                                                                 |
| G8  | About 600 `text-xs`/small-text usages: check `rem`, 200% zoom, 320px reflow; wide tables                                                                                 | 1.4.4, 1.4.10, 1.4.12       | `CompareTable`, `FitTable`, stats and region tables, `MobileCollapse`                                                                                                                                                                                                                                                                    |
| G9  | Small hit areas for chips/icon buttons; drag or gesture-only controls                                                                                                    | 2.5.8, 2.5.7                | `ChipChevronButton`, `CopyButton`, `InfoPopover`, `FieldInfoButton`, `PhotoBlurEditor`, `PhotoZoomDialog`, `RaceTouchControls`                                                                                                                                                                                                           |
| G10 | Moving content without a pause control: news ticker/marquee, carousels, live/parallax backgrounds, game                                                                  | 2.2.2, 2.3.3                | `NewsTicker`, `.news-marquee`, hero photo carousel, `LiveBackground`, `AlarmBackground`                                                                                                                                                                                                                                                  |
| G11 | No `prefers-contrast` or `forced-colors` support; token pairs only partly verified (muted on `--color-surface`, chips over photos/live backgrounds)                      | 1.4.3, 1.4.11               | `global.css`, `BackgroundPhotos`, `LiveBackground`                                                                                                                                                                                                                                                                                       |
| G12 | Inline foreign-language fragments without `lang` (ru/en review links, brand pronunciation, `LangBadge`); decorative images (flags, brand logos) may carry noisy alt text | 3.1.2, 1.1.1                | `ReviewLinks`, `BrandPronounce*`, `LangBadge`, `Flag`, `MarketFlag`, `BrandLogo`, `WikiHeroImage`, `VehiclePhotos`                                                                                                                                                                                                                       |
| G13 | 3D/360/AR/video viewers have no confirmed non-visual fallback; iframes need titles                                                                                       | 1.1.1, 1.2.x, 4.1.2         | `Model360Modal`, `Model3dModal`, `ShowroomAr`, `ArCameraDialog`, `YouTubeModal`, `VideoReviews`                                                                                                                                                                                                                                          |
| G14 | `theme-color` fixed `#ffffff`; confirm viewport allows zoom                                                                                                              | 1.4.4                       | `apps/web/index.html`                                                                                                                                                                                                                                                                                                                    |

## 4. Steps

Legend: size S/M/L; 🤖 = Claude can do alone, 👤 = needs the owner (screen readers, devices, decisions). Each step is independently shippable.

### Step 1 - Baseline audit (S, 🤖) - do first

- Run Lighthouse a11y (`mcp__chrome-devtools__lighthouse_audit`) and axe-core against a local `pnpm dev` on: `/` (search), a plate result, a VIN result, `/compare`, `/stats`,
  `/settings`, `/alarms`, `/news`, one `/read/*` article. Light, dark and blue themes; 360px and 1280px.
- Output: a table in this file (page x violation x node count) replacing section 3 guesses with facts. Tag each as confirmed/not reproduced.
- Done when: baseline table committed, G-items re-prioritised.

### Step 2 - Guard rails (S-M, 🤖) - stops regressions, so before the fixes

- Add `eslint-plugin-jsx-a11y` (pinned version, never `latest`; record the pin in `PLAN.md` "Version pins") to `eslint.config.mjs` for `apps/web`, `recommended` first,
  fix or locally disable with a reason. Respect the existing `target="_blank"` rule.
- Add `vitest-axe` (or `jest-axe` equivalent for the stack) with a small `a11y.test.tsx` helper; wire into 5 to 8 high-value component/route tests (`SearchField`,
  `ResultCard`, `ConfirmDialog`, `CompareTable`, `Layout`). Tests `await i18nReady`, never `import '@/i18n'`.
- Optional: Lighthouse CI or Playwright+axe job for the 5 key pages with a score floor set from the Step 1 baseline (raise later). Long CI shell goes to
  `infra/ci/<name>.sh` per CLAUDE_RULES; shellcheck covers it.
- Done when: lint + axe tests green in CI, new violations fail the build.

### Step 3 - Focus visibility, skip link, landmarks (S, 🤖)

- One global `:focus-visible` ring token in `@theme` (3:1 against adjacent colors in all three themes, 2px offset); remove or replace each of the 12 `outline-none` uses
  with the token. Check focus is not hidden under sticky bars/headers (2.4.11): `scroll-padding` for the sticky header and compare tray.
- Skip link as first focusable element in `Layout.tsx` ("Skip to content" -> `<main id=...>`), visually hidden until focused, i18n key in all packs.
- Landmark audit: `nav` names (`aria-label` when more than one), `aside`, one `h1` per route, no skipped heading levels (`SectionHeader`, `CompareSectionHeading`).
- Tests: skip link is first tab stop; axe `region`/`landmark-*` rules pass.

### Step 4 - Modals and popovers (M, 🤖)

- Extract one shared behavior (focus trap, `inert` or `aria-modal` background, Escape, focus return to the trigger, scroll lock, `aria-labelledby`) used by all ~20 dialogs; model
  it on `ConfirmDialog`. Prefer native `<dialog>` + `showModal()` where the browser matrix allows (it gives trap and `inert` for free); keep React 19 ref-as-prop style, one
  component per file, a `use-dialog-actions.ts` hook for side effects.
- Same pass for `InfoPopover`, `FieldInfoButton`, menus (`ExportMenuButton`, `AccountMenu`, `FavoriteLabelsButton`, `LayersPanel`): `aria-expanded`, `aria-controls`, Escape,
  arrow keys where the pattern requires it.
- Embedded third-party `<iframe>`s keep `sandbox={EMBED_SANDBOX}` + `referrerPolicy` (CLAUDE_RULES) and get a `title`.
- Tests: per dialog, Tab stays inside, Escape closes, focus returns.

### Step 5 - Route changes and live announcements (S-M, 🤖)

- On navigation: move focus to the route `h1` (or `<main tabIndex={-1}>`) and announce the new title through a single polite live region in `Layout`; skip on the initial load
  and on same-route param changes that keep the content.
- One shared `LiveAnnouncer` for search state ("Searching...", "Found: ...", "Not found", offline) instead of ad-hoc `role="status"` per component; keep existing
  skeleton `aria-busy` semantics. Errors use `role="alert"` only for user-blocking failures.
- Test: route change moves focus; announcer text is set once.

### Step 6 - Forms (S-M, 🤖)

- Every control has a visible label (placeholder is not a label), `autocomplete` tokens on email/name fields, errors linked with `aria-describedby` + `aria-invalid`, an error
  summary or focus-to-first-error on submit (3.3.1), and no re-entry of already-entered data (3.3.7).
- Plate/VIN input (`SearchField`): `inputMode`, `autocapitalize="characters"`, `spellcheck=false`, a hint that explains accepted formats and announces the normalization result
  ("Searching for `AA1234BB`"). Normalization logic stays in `@carplates/shared` `normalizePlate`; this is display only.
- Auth (`EmailSignInForm`, `ReauthDialog`, `DeleteAccountDialog`) and `ContactForm`: no cognitive-test-only steps (3.3.8), paste allowed.

### Step 7 - Charts, maps, data tables (L, 🤖, split per feature)

Pattern for each chart/map (start with the shared `charts/*`, `RankBars`, `BarList`, then maps and compare):

- A text alternative: `role="img"` + `aria-label` summary **and** a "View data as table" disclosure with the real numbers (reuse the data already in the component).
- No color-only encoding: add labels, patterns or markers; marks and borders reach 3:1; legends are text.
- Interactive regions/points (`StatsMap`, `RegionMap`, `HazardMap`, `AlarmMap`, `FleetScatter`): reachable and operable by keyboard (roving `tabindex`, arrow keys, Enter), visible focus, tooltip content also available on focus.
- Real `<table>` markup for tabular data: `<caption>`, `<th scope>`, sortable headers as buttons with `aria-sort` (`CompareTable`, `FitTable`, `WantedStatsTable`, history tables).
- Safety stars, status chips, risk flags: expose the value as text (`SafetyStarsChip`, `WantedChip`, `RegionAlarmChip`, `CO2Badge`).
- Mind offline/PWA contracts (CLAUDE.md): a11y-only changes do not touch `schemas.ts`.
- Ship per feature (maps first, then compare, then stats), each with an axe test.

### Step 8 - Motion and moving content (S, 🤖)

- Pause/stop/hide control for the news ticker/marquee, hero carousel autoplay and live backgrounds (2.2.2); under `prefers-reduced-motion` they start paused or static, not
  just shortened. `.news-marquee` keeps `:focus-within` pause; add hover pause and a visible button.
- Game (`/race`) and quizzes: keyboard-playable or documented as not (`RaceControlsHelp`); nothing flashes more than 3 times a second (2.3.1).
- Card tilt (`CardTiltToggle`) stays opt-in; confirm it is off under reduced motion.

### Step 9 - Zoom, reflow, text spacing, target size (M, 🤖)

- Replace fixed `px` font sizes under 12px with `rem`; test at 200% and 400% zoom and at 320px width: no horizontal page scroll except inside data tables/maps (2.x 1.4.10).
- Text-spacing override test (1.4.12: line height 1.5, letter 0.12em, word 0.16em, paragraph 2em): no clipped or overlapping text in chips, cards, tables.
- Hit areas at least 24x24 CSS px (2.5.8), 44px on touch for primary actions (`ChipChevronButton`, `CopyButton`, `InfoPopover`, `ScrollButtons`, `RaceTouchButton`). Use padding
  or a pseudo-element hit area, not a bigger visual.
- Drag/gesture features get a single-pointer alternative (2.5.7): `PhotoBlurEditor`, carousel swipe (arrows/dots exist), map pan/zoom (buttons exist).
- Confirm viewport meta allows zoom; make `theme-color` follow the theme (`media` variants or set from `ui-store`).

### Step 10 - Contrast, high-contrast and forced colors (M, 🤖)

- Compute every text/background and UI-component token pair in light, dark and blue themes with a script (Node/`tsx` one-off; no Python on this machine): text 4.5:1
  (3:1 large), UI components and focus 3:1. Fix tokens in `@theme`, not component by component.
- Check text over `BackgroundPhotos`, `LiveBackground`, `AlarmBackground`, wiki hero image and recolored photos: add a scrim or solid chip background where it fails.
- Add `@media (prefers-contrast: more)` (stronger borders and muted text) and `@media (forced-colors: active)` (system colors, keep borders/icons via `currentColor`,
  `forced-color-adjust` only where necessary). Per the project memory, HDR/oklch colors keep an sRGB fallback; contrast is checked on the fallback.
- Color is never the only status carrier (also G6).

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

Priority rule: WCAG level A failures and keyboard/screen-reader blockers first, then AA visual, then polish. Re-rank after the Step 1 baseline.

| Priority | Steps (in build order)                                                                                                              | Why                                                                                              |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **P0**   | 1 baseline, 2 guard rails                                                                                                           | Facts first; lint + axe stop regressions, everything after is verified by them                   |
| **P1**   | 3 focus/skip link, 4 modals, 5 route announce, 6 forms                                                                              | Level A/AA keyboard and screen-reader blockers (2.1.2, 2.4.1, 2.4.3, 2.4.7, 3.3.x); separate PRs |
| **P2**   | 8 motion (2.2.2 is level A, S), 11 lang/alt/media (S-M), 7 charts/maps/tables (L, per feature: shared charts, maps, compare, stats) | Level A items are cheap, so go early; Step 7 is largest (about 20 visualizations)                |
| **P3**   | 9 zoom/reflow/target size, 10 contrast/forced-colors                                                                                | AA visual; Step 10 contrast script may promote to P1 if the baseline shows token failures        |
| **P4**   | 12 manual assistive-tech pass + statement                                                                                           | Owner-only (👤); last, and again after any large redesign                                        |

Notes: Steps 8 to 11 are independent of each other; Step 3 should precede Step 4 (the shared dialog reuses the focus token).

Rough effort: S about 0.5 day, M about 1 to 2 days, L about 3 to 5 days. Total about 2 to 3 weeks of part-time work if done in full; steps 1 to 6 alone cover the largest risk.

## 5a. Next session handoff

Next action: **Step 1** (baseline). Nothing is built; no code changed yet. Update this file's status line and PLAN.md checkboxes as steps land. Prompt to start a new session:

> Continue the WCAG 2.2 AA work in carplates-v2. Read `docs/accessibility-plan.md` (sections 3, 4, 5, 5a) and the "Accessibility" block in `PLAN.md`; follow CLAUDE.md and CLAUDE_RULES.md. Start with Step 1 (baseline audit): run `pnpm dev`, use `mcp__chrome-devtools__lighthouse_audit` plus axe-core on `/`, a plate result, a VIN result, `/compare`, `/stats`, `/settings`, `/alarms`, `/news`, one `/read/*` article, in light/dark/blue themes at 360px and 1280px. Replace the section 3 guesses with a table (page x violation x node count, confirmed / not reproduced), re-prioritise the G-items and section 5, tick Step 1 in PLAN.md. Then do Step 2 (pinned `eslint-plugin-jsx-a11y` recorded in PLAN.md "Version pins", `vitest-axe` helper and tests that `await i18nReady`). Do not commit; suggest a commit message at the end (no Co-Authored-By). Ask me before choosing native `<dialog>` vs custom trap (Step 4).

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
