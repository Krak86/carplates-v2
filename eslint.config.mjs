import js from '@eslint/js'
import pluginQuery from '@tanstack/eslint-plugin-query'
import prettier from 'eslint-config-prettier'
import drizzle from 'eslint-plugin-drizzle'
import importX from 'eslint-plugin-import-x'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

import { noExternalAfterInternal } from './eslint-rules/import-order.mjs'
import { jsxNoTargetBlank } from './eslint-rules/jsx-no-target-blank.mjs'
import { noBareUseStore } from './eslint-rules/no-bare-usestore.mjs'
import { noRawConsole } from './eslint-rules/no-raw-console.mjs'

// no-restricted-syntax replaces (not merges) per file, so every block that sets it must spread these.
const forwardRefBan = [
  {
    selector: "CallExpression[callee.name='forwardRef']",
    message: 'forwardRef is removed in React 19 — use ref-as-prop: ref?: React.Ref<T> in Props.'
  },
  {
    selector: "CallExpression[callee.object.name='React'][callee.property.name='forwardRef']",
    message: 'forwardRef is removed in React 19 — use ref-as-prop: ref?: React.Ref<T> in Props.'
  }
]

const localPlugins = {
  'import-rules': { rules: { 'no-external-after-internal': noExternalAfterInternal } },
  'store-rules': { rules: { 'no-bare-usestore': noBareUseStore } },
  'jsx-rules': { rules: { 'no-target-blank': jsxNoTargetBlank } },
  'console-rules': { rules: { 'no-raw-console': noRawConsole } }
}

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.cache/**',
      '**/coverage/**',
      // mutation testing output (pnpm test:mutation)
      '**/.stryker-tmp/**',
      '**/reports/mutation/**',
      '**/.vite/**',
      'eslint-rules/**',
      '.claude/mods/**',
      // Own toolchains (Angular, Vue, Astro, Next, Strapi, WordPress): each app lints itself (docs/stack-expansion-plan.md).
      'apps/admin-ng/**',
      'apps/admin-vue/**',
      'apps/landing/**',
      'apps/console/**',
      'apps/cms/**',
      'apps/wp-carsua/**',
      'services/alpr/scripts/eval.mjs',
      'services/alpr/scripts/eval-faces.mjs',
      'services/alpr/scripts/eval-vehicle.mjs',
      'services/alpr/scripts/eval-model.mjs',
      'services/alpr/scripts/fetch-wikimedia.mjs',
      'services/alpr/scripts/guess-photo.mjs',
      'services/alpr/scripts/scan-clashes.mjs',
      'services/alpr/eval/**',
      'services/asr/eval/**',
      'infra/db/migrations/**'
    ]
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  importX.configs['flat/recommended'],
  importX.configs['flat/typescript'],

  // ---- all TypeScript, every package ---------------------------------------
  {
    files: ['**/*.{ts,tsx}'],
    plugins: localPlugins,
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      // The editor's ESLint server loads several app configs in one process; typescript-eslint throws when more
      // than one inferred tsconfigRootDir is registered (apps/landing, apps/admin-ng), so pin ours.
      parserOptions: { tsconfigRootDir: import.meta.dirname }
    },
    settings: {
      'import-x/resolver': {
        typescript: {
          noWarnOnMultipleProjects: true,
          project: ['packages/*/tsconfig.json', 'apps/*/tsconfig.json', 'scripts/tsconfig.json']
        }
      }
    },
    rules: {
      // CWE-95: code from strings (CSP forbids it at runtime, this catches it at commit time)
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/explicit-function-return-type': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports', disallowTypeAnnotations: false }
      ],
      // noisy, low-signal on namespace-style default exports (i18next, tseslint, …)
      'import-x/no-named-as-default': 'off',
      'import-x/no-named-as-default-member': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          caughtErrorsIgnorePattern: '^_',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          ignoreRestSiblings: true
        }
      ],
      'import-rules/no-external-after-internal': 'warn',
      'console-rules/no-raw-console': 'warn',
      // phantom-dependency guard — an import that resolves via the hoisted tree
      // but is not declared in the nearest package.json. tsc does not replicate
      // no-extraneous-dependencies; includeTypes covers `import type … from 'x'`.
      'import-x/no-unresolved': ['warn', { ignore: ['^virtual:'] }],
      'import-x/no-extraneous-dependencies': ['warn', { devDependencies: true, includeTypes: true }],
      'no-restricted-syntax': ['error', ...forwardRefBan],
      // CLAUDE.md: type over interface (global augmentations in .d.ts files merge, so they stay interfaces)
      '@typescript-eslint/consistent-type-definitions': ['error', 'type']
    }
  },
  {
    files: ['**/*.d.ts', 'apps/web/src/lib/google-identity.ts', 'apps/web/src/lib/turnstile.ts'], // the latter two use `declare global { interface Window }`
    rules: { '@typescript-eslint/consistent-type-definitions': 'off' }
  },

  // Tests feed `javascript:` URLs to sanitizers on purpose.
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-script-url': 'off',
      // vi.mock(import('./x.js'), …) types the factory against the real module; a string path does not.
      'no-restricted-syntax': [
        'error',
        ...forwardRefBan,
        {
          selector:
            "CallExpression[callee.object.name='vi'][callee.property.name=/^(mock|doMock)$/][arguments.0.type=/^(Literal|TemplateLiteral)$/]",
          message: "Use vi.mock(import('./x.js'), factory) (typed factory), not a string path."
        }
      ]
    }
  },

  // apps/web has an @/ alias, so parent-relative traversal there is a smell.
  // Node ESM code (api, scripts, db) legitimately uses ../ and is exempt.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    ignores: ['apps/web/**/index.ts', 'apps/web/**/index.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['../*'], message: 'Use the @/ alias instead of parent-relative imports.' }] }
      ]
    }
  },

  // apps/api has an @/ alias (= src; tsx + vitest resolve it, `tsc-alias` rewrites dist/). Migrated file by file:
  // a warning, so a file you touch gets fixed. Files `e2e/` imports (`src/test/e2e-session.ts`, `int-setup.ts`) run outside the
  // alias and must not use `@/` (they import no `../` today).
  {
    files: ['apps/api/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'warn',
        { patterns: [{ group: ['../*'], message: 'Use the @/ alias (= src) instead of parent-relative imports.' }] }
      ]
    }
  },

  // ---- apps/web : React 19 hooks + TanStack Query -----------------------------
  // eslint-plugin-react is omitted: 7.37.x calls context.getFilename(), removed
  // in ESLint 10. react-hooks (incl. the React Compiler family) covers what
  // matters here.
  // Plain browser scripts served as-is from public/ (no bundler, no TS).
  {
    files: ['apps/web/public/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } }
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, ...localPlugins },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'react-hooks/preserve-manual-memoization': 'error',
      'react-hooks/set-state-in-render': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'error',
      'react-hooks/static-components': 'warn',
      'react-hooks/incompatible-library': 'warn',
      // Effects are for external systems; a justified one-line disable marks the few that sync with one (cameras, the router).
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/refs': 'error',
      'store-rules/no-bare-usestore': 'error',
      // CWE-1022 reverse tabnabbing (local: eslint-plugin-react lacks ESLint 10 support)
      'jsx-rules/no-target-blank': 'error'
    }
  },
  // WCAG 2.2 AA guard rail (docs/accessibility-plan.md Step 2): jsx-a11y `recommended`, scoped to apps/web.
  // 6.10.2 declares eslint <=9 in its peers; it runs on ESLint 10 (see PLAN.md "Version pins").
  {
    ...jsxA11y.flatConfigs.recommended,
    files: ['apps/web/**/*.{ts,tsx}']
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    rules: {
      // First-field focus in dialogs/forms is deliberate (docs/accessibility-plan.md Step 4/5 own the focus policy);
      // WCAG has no criterion against it.
      'jsx-a11y/no-autofocus': 'off',
      // Labels built from nested <span>{t('key')}</span> are text the rule cannot see at the default depth.
      'jsx-a11y/label-has-associated-control': ['error', { assert: 'either', depth: 4 }]
    }
  },
  {
    ...pluginQuery.configs['flat/recommended'][0],
    files: ['apps/web/**/*.{ts,tsx}']
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    rules: {
      '@tanstack/query/exhaustive-deps': 'off',
      '@tanstack/query/no-rest-destructuring': 'error',
      '@tanstack/query/stable-query-client': 'error',
      '@tanstack/query/no-unstable-deps': 'error',
      '@tanstack/query/no-void-query-fn': 'error',
      '@tanstack/query/infinite-query-property-order': 'error',
      '@tanstack/query/mutation-property-order': 'error',
      '@tanstack/query/prefer-query-options': 'error'
    }
  },

  // ---- apps/api : Node + Drizzle write guards --------------------------------
  {
    files: ['apps/api/**/*.ts'],
    plugins: { drizzle },
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'drizzle/enforce-delete-with-where': ['error', { drizzleObjectName: ['db', 'tx'] }],
      'drizzle/enforce-update-with-where': ['error', { drizzleObjectName: ['db', 'tx'] }],
      // Nest DI + emitDecoratorMetadata needs constructor-injected types as
      // runtime value imports; separating them breaks resolution.
      '@typescript-eslint/consistent-type-imports': 'off'
    }
  },

  // ---- tests : mock factories and vi.fn helpers need no return types ----------
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/explicit-function-return-type': 'off' }
  },

  // ---- scripts : CLIs may print ---------------------------------------------
  {
    files: [
      'scripts/**/*.ts',
      'scripts/**/*.mjs',
      'infra/ci/*.mjs',
      'infra/gen-vector-tests.mjs',
      'services/asr/scripts/*.mjs'
    ],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'console-rules/no-raw-console': 'off' }
  },

  // ---- flat-config files themselves ---------------------------------------
  {
    files: ['*.mjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'import-x/no-named-as-default': 'off',
      'import-x/no-named-as-default-member': 'off'
    }
  },

  prettier
)
