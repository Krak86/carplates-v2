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
      '**/.vite/**',
      'eslint-rules/**',
      '.claude/mods/**',
      'services/alpr/eval.mjs',
      'services/alpr/eval-faces.mjs',
      'services/alpr/eval-vehicle.mjs',
      'services/alpr/scan-clashes.mjs',
      'services/alpr/eval/**',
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
      sourceType: 'module'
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
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='forwardRef']",
          message: 'forwardRef is removed in React 19 — use ref-as-prop: ref?: React.Ref<T> in Props.'
        },
        {
          selector: "CallExpression[callee.object.name='React'][callee.property.name='forwardRef']",
          message: 'forwardRef is removed in React 19 — use ref-as-prop: ref?: React.Ref<T> in Props.'
        }
      ]
    }
  },

  // Tests feed `javascript:` URLs to sanitizers on purpose.
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: { 'no-script-url': 'off' }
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
      'react-hooks/purity': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/incompatible-library': 'warn',
      // off to avoid churn on legacy patterns — enforced by hand per CLAUDE_RULES.md
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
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
  // Known debt, shrink only: overlay dialogs that close on a backdrop click (+ stopPropagation on the panel). Keyboard
  // close (Escape / close button) exists, but the markup is replaced by the shared modal in Step 4 (accessibility-plan.md);
  // delete each file from this list as it migrates. New files must pass the rules.
  {
    files: [
      'apps/web/src/components/AuctionVinModal.tsx',
      'apps/web/src/components/SharePhotoDialog.tsx',
      'apps/web/src/components/TranslateDialog.tsx',
      'apps/web/src/components/PhotoZoomDialog.tsx',
      'apps/web/src/components/auth/DeleteAccountDialog.tsx',
      'apps/web/src/components/auth/SignOutDialog.tsx',
      'apps/web/src/components/market/MarketListModal.tsx',
      'apps/web/src/components/market/MarketModal.tsx',
      'apps/web/src/components/ui/ConfirmDialog.tsx',
      'apps/web/src/routes/alarms/LossesSection.tsx',
      'apps/web/src/routes/profile/ReauthDialog.tsx'
    ],
    rules: {
      'jsx-a11y/click-events-have-key-events': 'off',
      'jsx-a11y/no-static-element-interactions': 'off',
      'jsx-a11y/no-noninteractive-element-interactions': 'off'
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
    files: ['scripts/**/*.ts', 'scripts/**/*.mjs', 'infra/ci/*.mjs', 'infra/gen-vector-tests.mjs'],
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
