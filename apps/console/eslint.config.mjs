import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

import { noExternalAfterInternal } from '../../eslint-rules/import-order.mjs'

// The root eslint config ignores apps/console (own toolchain, Next's flat config); this one lints it: `pnpm --filter @carplates/console lint`.
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'next-env.d.ts']),
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'import-rules': { rules: { 'no-external-after-internal': noExternalAfterInternal } } },
    languageOptions: {
      // Two inferred tsconfig roots in one editor ESLint process throw (apps/landing, apps/admin-ng): pin ours.
      parserOptions: { tsconfigRootDir: import.meta.dirname }
    },
    rules: {
      // Imports: external packages, one blank line, then own code through the `@/` alias (= src).
      'import-rules/no-external-after-internal': 'warn',
      'no-restricted-imports': [
        'warn',
        { patterns: [{ group: ['../*'], message: 'Use the @/ alias (= src) instead of parent-relative imports.' }] }
      ],
      // Repo rule: `type` over `interface`.
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' }
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]
    }
  }
])
