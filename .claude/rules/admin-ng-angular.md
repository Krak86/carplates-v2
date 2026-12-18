---
paths:
  - 'apps/admin-ng/**'
---

# apps/admin-ng (Angular 22 admin)

Plan: `docs/stack-expansion-plan.md` Phase 2 (read the section first). Skills: `angular-developer` (code), `angular-new-app` (CLI), `graphql-operations` (documents), `apollo-client`. **These rules win over the vendored skills.** Generated from the Angular CLI's own `CLAUDE.md` (removed; this file replaces it).

- Static SPA at `/admin-ng/` (base href), no SSR, zoneless, own build (`ng`), never imports from `apps/web`. Shared code only through `@carplates/shared` and `packages/graphql`.
- Exact pins (no `^`/`~`), `typescript` and `vitest` from `catalog:`. `@angular/*` move together (same version, 24 h `minimumReleaseAge` applies).
- Talks to the API same-origin (`/api`, session cookie; dev proxy in `proxy.conf.json`). Zod for REST responses; GraphQL goes through Apollo with codegen typed documents. Never hard-code hosts: one module for URLs.
- **Components**: standalone is the default (never set `standalone: true`); `OnPush` is the default (do not set it); `input()` / `output()` / `model()` functions, `computed()`, `linkedSignal()`; native control flow (`@if`/`@for`/`@switch`), no `ngClass`/`ngStyle` (use `class`/`style` bindings), no `CommonModule`; `host: {}` instead of `@HostBinding`/`@HostListener`; **templates: inline only when <= ~8 lines, otherwise `templateUrl` to a sibling `<name>.html`** (and `styleUrl` to `<name>.css` if a component ever needs its own styles); the `.html` files get the Angular template lint (a11y) and Prettier `angular` parser, inline ones do not. `templateUrl`/`styleUrl` are the only relative paths allowed.
- **Imports**: external packages first (Angular, rxjs, apollo), one blank line, then own code through the `@/` alias (= `src/app`, `tsconfig.json` `paths`); never `./` or `../` (same as `apps/web`). Enforced by `import-x/order` + `no-restricted-imports` in `eslint.config.mjs`; `eslint . --fix` regroups. After editing `tsconfig*.json` `paths` the editor shows false "Unknown reference" / "Object is of type unknown" errors until you run **TypeScript: Restart TS Server** (or Reload Window); trust `ng build` / `tsc -p tsconfig.app.json`, not the stale squiggles.
- **State**: signals; no `mutate` (use `set`/`update`); keep transformations pure. Prefer Signal Forms (`@angular/forms/signals`), else Reactive forms.
- **Services**: single responsibility; `@Service` over `@Injectable({ providedIn: 'root' })` (Angular 22+); `inject()` not constructor injection. Lazy-load feature routes.
- **Accessibility**: must pass axe and WCAG AA (focus management, contrast, ARIA). `NgOptimizedImage` for static images (not inline base64).
- Types: strict, no `any` (use `unknown`), `type` over `interface`. Do not assume globals such as `new Date()` in templates.
- UI text: "-" not an em dash (comments may keep it). Styling: Tailwind v4 with the same tokens as `apps/web` `global.css` (step 8).
- Tests: Vitest through `ng test` (`vi.fn` / `vi.mock`, never Jest APIs); colocated `*.spec.ts` (Angular default) is allowed here.
- **CSP**: the site policy has no `'unsafe-eval'` and no inline script. `@/core/zod-config` (`z.config({ jitless: true })`) must stay the **first import of `main.ts`** (zod probes `new Function` otherwise: a console issue and a Sentry CSP report per load, same as `apps/web`). Keep `optimization.styles.inlineCritical: false`. Check a production build under the real Caddyfile (`docs/deploy.md` "Angular admin"): console empty, no `securitypolicyviolation`.
- Buttons: the visible text is the accessible name (no `aria-label` that differs from it, WCAG 2.5.3).
- Never spawn jobs from the API for admin actions: the queue + VPS cron design is in Phase 2 step 7.
