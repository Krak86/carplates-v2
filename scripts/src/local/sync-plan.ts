import { hasFlag, listFlag, parseChoices } from './flags.js'
import { HISTORY_STEPS, SOURCE_GROUPS, sourcesOf, type Source, type SourceGroup } from './sources.js'

/** The groups `pnpm sync:real` runs when no `--only` / `--all` is given: everything except the slow crawlers. */
export const DEFAULT_GROUPS: readonly SourceGroup[] = ['registry', 'feeds', 'external']

/** The groups to run, in manifest order. */
export function selectGroups(args: readonly string[]): SourceGroup[] {
  if (hasFlag(args, '--all')) return [...SOURCE_GROUPS]
  const only = parseChoices(listFlag(args, '--only'), SOURCE_GROUPS, '--only')
  const wanted = only.length ? only : DEFAULT_GROUPS
  return SOURCE_GROUPS.filter(g => wanted.includes(g))
}

/** The entries to run for the chosen groups; `--history` puts the one-off backfills before the daily feed commands. */
export function planFor(groups: readonly SourceGroup[], history: boolean): Source[] {
  return groups.flatMap(g => [...(history && g === 'feeds' ? HISTORY_STEPS : []), ...sourcesOf(g)])
}
