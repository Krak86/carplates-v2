/** Photos a catalog page shows on top. */
export const CATALOG_PHOTO_COUNT = 4

/** Up to `count` model years spread evenly from the newest to the oldest (both ends included); empty without a range. */
export function photoYears(
  yearMin: number | null | undefined,
  yearMax: number | null | undefined,
  count: number = CATALOG_PHOTO_COUNT
): number[] {
  if (!yearMin || !yearMax || yearMax < yearMin) return []
  const span = yearMax - yearMin
  const n = Math.min(count, span + 1)
  if (n === 1) return [yearMax]
  const years = Array.from({ length: n }, (_, i) => yearMax - Math.round((i * span) / (n - 1)))
  return [...new Set(years)]
}
