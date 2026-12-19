import eslint from '@eslint/js'
import astro from 'eslint-plugin-astro'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// The root eslint config ignores apps/landing (own toolchain); this one lints it: `pnpm --filter @carplates/landing lint`.
export default tseslint.config(
  { ignores: ['dist/**', '.astro/**'] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    files: ['**/*.{ts,tsx,astro}'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
      // No type-aware rules here, but typescript-eslint still infers a root dir per parse: the editor's ESLint server
      // loads this config next to apps/admin-ng's in one process, and two inferred roots throw. Pin ours.
      parserOptions: { tsconfigRootDir: import.meta.dirname }
    },
    rules: {
      // Repo rule: `type` over `interface`.
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' }
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // The build logs which collections loaded; this is a build-time CLI context, not app code.
      'no-console': 'off'
    }
  }
)
