import type { BlockNode } from './blocks.ts'
import { LOCALES, localePath, type Locale } from './locales.ts'

type Localized = { documentId: string; locale: Locale; slug: string }

/**
 * The same Strapi document in each locale shares a `documentId` but has its own (localized) slug:
 * `documentId` -> `{ locale: path }`, the input of hreflang alternates and of the language switcher.
 */
export function pathsByDocument(
  entries: readonly Localized[],
  section: string
): Map<string, Partial<Record<Locale, string>>> {
  const map = new Map<string, Partial<Record<Locale, string>>>()
  for (const entry of entries) {
    const paths = map.get(entry.documentId) ?? {}
    paths[entry.locale] = localePath(entry.locale, `${section}/${entry.slug}`)
    map.set(entry.documentId, paths)
  }
  return map
}

/** A path that exists in every locale (home, list pages, brand and region pages). */
export function pathInAllLocales(path: string): Record<Locale, string> {
  return Object.fromEntries(LOCALES.map(locale => [locale, localePath(locale, path)])) as Record<Locale, string>
}

/** Newest first (by an ISO date string); ties keep their order. */
export function newestFirst<T>(items: readonly T[], publishedAt: (item: T) => string): T[] {
  return [...items].sort((a, b) => publishedAt(b).localeCompare(publishedAt(a)))
}

/** Landing blocks in display order; `hero` is the intro override, the rest are sections. */
export function splitLandingBlocks<T extends { key: string; order?: number | null | undefined }>(
  blocks: readonly T[]
): { hero: T | undefined; sections: T[] } {
  const ordered = [...blocks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  return { hero: ordered.find(b => b.key === 'hero'), sections: ordered.filter(b => b.key !== 'hero') }
}

/** FAQ in display order (`order`, then question). */
export function orderedFaqs<T extends { order?: number | null | undefined; question: string }>(
  faqs: readonly T[]
): T[] {
  return [...faqs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.question.localeCompare(b.question))
}

type StoryBlockLike =
  | { __component: 'blocks.rich-text'; body: BlockNode[] }
  | {
      __component: 'blocks.stat'
      label: string
      value: string
      unit?: string | null | undefined
      note?: string | null | undefined
    }

export type StorySegment =
  | { kind: 'text'; body: BlockNode[] }
  | {
      kind: 'stats'
      items: { label: string; value: string; unit?: string | null | undefined; note?: string | null | undefined }[]
    }

/** A story's dynamic zone as render segments: consecutive stat blocks become one grid. */
export function storySegments(blocks: readonly StoryBlockLike[] | null | undefined): StorySegment[] {
  const out: StorySegment[] = []
  for (const block of blocks ?? []) {
    if (block.__component === 'blocks.rich-text') {
      out.push({ kind: 'text', body: block.body })
      continue
    }
    const item = { label: block.label, value: block.value, unit: block.unit, note: block.note }
    const last = out[out.length - 1]
    if (last?.kind === 'stats') last.items.push(item)
    else out.push({ kind: 'stats', items: [item] })
  }
  return out
}
