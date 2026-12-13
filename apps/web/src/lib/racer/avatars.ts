import { AVATAR_COUNT } from '@carplates/shared'

/**
 * Racer avatars (`assets/avatars/avatar-NN.webp` 96 px and `avatar-NN-lg.webp` 192 px, made by `scripts/racer-render/avatars.mjs`).
 * `no-inline` keeps them out of the JS as data URIs, so the PWA glob `assets/avatar-*.webp` precaches them like the flags.
 */
const SMALL = import.meta.glob<string>('./assets/avatars/avatar-[0-9][0-9].webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default'
})
const LARGE = import.meta.glob<string>('./assets/avatars/avatar-[0-9][0-9]-lg.webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default'
})

/** The portrait of avatar `index` (0…AVATAR_COUNT - 1); `large` = the 192 px one for the versus screen. */
export function avatarUrl(index: number, large = false): string | undefined {
  if (!Number.isInteger(index) || index < 0 || index >= AVATAR_COUNT) return undefined
  const nn = String(index + 1).padStart(2, '0')
  return (large ? LARGE : SMALL)[`./assets/avatars/avatar-${nn}${large ? '-lg' : ''}.webp`]
}
