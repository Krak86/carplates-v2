import wordpress from '@wordpress/scripts/config/eslint.config.cjs'

export default [
  ...wordpress,
  // Layout follows the repo's Prettier config (`pnpm format`), not the WordPress Prettier fork.
  { rules: { 'prettier/prettier': 'off' } }
]
