// Architecture rules, run by `pnpm lint:arch` (docs/testing-extras-plan.md). `@/` differs per app, so the script calls
// depcruise once per tsconfig; the rules are the same in every run.
const APP_PACKAGES = '@carplates/(api|web|admin-ng|admin-vue|console|landing|cms|scripts|e2e)($|/)'

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-cycles',
      comment: 'No runtime import cycles (type-only imports do not count).',
      severity: 'error',
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ['type-only'] } }
    },
    {
      name: 'shared-is-a-leaf',
      comment: 'packages/shared is used by every app: it imports no other workspace code.',
      severity: 'error',
      from: { path: '^packages/shared/' },
      to: { path: '^(apps|scripts)/|^packages/(?!shared/)|@carplates/(?!shared($|/))' }
    },
    {
      name: 'no-app-to-app',
      comment: 'An app never imports another app; share code through packages/.',
      severity: 'error',
      from: { path: '^apps/([^/]+)/' },
      to: { path: `^apps/|^scripts/|${APP_PACKAGES}`, pathNot: '^apps/$1/' }
    },
    {
      name: 'packages-below-apps',
      comment: 'packages/ never imports from apps/ or scripts/.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: `^(apps|scripts)/|${APP_PACKAGES}` }
    },
    {
      name: 'no-test-code-in-api',
      comment: 'Production api code never imports the test helpers in src/test/.',
      severity: 'error',
      from: { path: '^apps/api/src/', pathNot: '^apps/api/src/test/' },
      to: { path: '^apps/api/src/test/' }
    }
  ],
  options: {
    // see type-only imports too, so the border rules cover them
    tsPreCompilationDeps: true,
    doNotFollow: { path: '(^|/)(node_modules|dist)/' },
    exclude: { path: '\\.(test|spec)\\.tsx?$' }
  }
}
