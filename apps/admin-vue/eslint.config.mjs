import eslint from '@eslint/js'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import importX from 'eslint-plugin-import-x'
import vue from 'eslint-plugin-vue'
import vueA11y from 'eslint-plugin-vuejs-accessibility'

// The root eslint config ignores apps/admin-vue (own toolchain); this one lints it: `pnpm --filter @carplates/admin-vue lint`.
export default defineConfigWithVueTs(
  { ignores: ['dist/**', 'src/graphql/generated.ts', 'codegen.ts'] },
  eslint.configs.recommended,
  vue.configs['flat/recommended'],
  vueA11y.configs['flat/recommended'],
  vueTsConfigs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } },
    plugins: { 'import-x': importX },
    rules: {
      // Imports (`.claude/rules/ts-imports.md`): external packages, blank line, then own code through the `@/` alias (= src); never relative.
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
        { patterns: [{ group: ['./*', '../*'], message: 'Use the @/ alias (src) instead of a relative path.' }] }
      ],
      // Repo rule: `type` over `interface`.
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' }
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'vue/block-lang': ['error', { script: { lang: 'ts' } }],
      'vue/define-macros-order': ['error', { order: ['defineProps', 'defineEmits'] }],
      'vue/multi-word-component-names': 'error'
    }
  },
  {
    files: ['**/*.test.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off', '@typescript-eslint/no-unsafe-type-assertion': 'off' }
  }
)
