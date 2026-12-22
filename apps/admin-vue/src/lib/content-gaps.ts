import type { Make } from '@/lib/makes'

export type ContentGap = {
  /** 1-based position among all makes by registered cars (biggest = 1). */
  rank: number
  make: Make
}

export type ContentGaps = {
  /** Makes without a data story, biggest first. */
  gaps: ContentGap[]
  /** Makes that have at least one data story. */
  covered: number
  total: number
}

/** A story's `brandSlug` and a make's `id` are both lowercase URL slugs; trim and lowercase so a typo in case does not hide a match. */
export const normalizeBrandSlug = (slug: string): string => slug.trim().toLowerCase()

/** Compares the catalog with the brand slugs of the data stories (drafts and published alike). Pure: no I/O, no reactivity. */
export function findContentGaps(makes: readonly Make[], brandSlugs: readonly string[]): ContentGaps {
  const covered = new Set(brandSlugs.map(normalizeBrandSlug))
  const ranked = makes.toSorted((a, b) => b.cars - a.cars).map((make, index) => ({ rank: index + 1, make }))
  const gaps = ranked.filter(({ make }) => !covered.has(normalizeBrandSlug(make.id)))
  return { gaps, covered: ranked.length - gaps.length, total: ranked.length }
}
