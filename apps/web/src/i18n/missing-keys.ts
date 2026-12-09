import { sliceOf } from './packs'

type Options = {
  /** True while the slice holding `key` is still being fetched (or its `ua` delta is on its way): the key is not missing yet. */
  isSettling: (key: string) => boolean
  /** Dev: a console warning; prod: a Sentry breadcrumb. Called once per key. */
  report: (key: string, slice: string) => void
}

/**
 * i18next `missingKeyHandler`: reports a key that no loaded bundle (nor the `ua` fallback) can answer, once per key. The static
 * `packs.test.ts` cannot see a pack key used through a shared or eager importer of an owner file; this catches it at runtime.
 * A key whose pack is still loading is skipped and stays reportable, so lazy loading never raises it.
 */
export function createMissingKeyHandler({
  isSettling,
  report
}: Options): (lngs: readonly string[], ns: string, key: string) => void {
  const seen = new Set<string>()
  return (_lngs, _ns, key) => {
    if (seen.has(key) || isSettling(key)) return
    seen.add(key)
    report(key, sliceOf(key))
  }
}
