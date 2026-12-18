import eslint from '@eslint/js'
import angular from 'angular-eslint'
import importX from 'eslint-plugin-import-x'
import tseslint from 'typescript-eslint'

// The root eslint config ignores apps/admin-ng (own toolchain); this one lints it: `pnpm --filter @carplates/admin-ng lint`.
export default tseslint.config(
  { ignores: ['dist/**', '.angular/**', 'src/app/graphql/generated.ts'] },
  {
    files: ['**/*.ts'],
    extends: [eslint.configs.recommended, tseslint.configs.strictTypeChecked, angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['codegen.ts'] },
        tsconfigRootDir: import.meta.dirname
      }
    },
    plugins: { 'import-x': importX },
    rules: {
      // Imports: external packages, blank line, then own code through the `@/` alias (= src/app); never relative paths.
      'import-x/order': [
        'error',
        {
          groups: [['builtin', 'external'], 'internal'],
          pathGroups: [{ pattern: '@/**', group: 'internal' }],
          pathGroupsExcludedImportTypes: ['builtin'],
          'newlines-between': 'always'
        }
      ],
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['./*', '../*'], message: 'Use the @/ alias (src/app) instead of a relative path.' }] }
      ],
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'adm', style: 'camelCase' }],
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'adm', style: 'kebab-case' }],
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      // Repo rule: `type` over `interface`.
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      // `$event.preventDefault()` style handlers and template-bound promises are fine here.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }]
    }
  },
  {
    files: ['**/*.spec.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off', '@typescript-eslint/no-unsafe-type-assertion': 'off' }
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility]
  }
)
