import type { ReactNode } from 'react'
import type { RacePlayer } from '@carplates/shared'

import { isBotId } from '@/lib/racer/bot'
import { avatarUrl } from '@/lib/racer/avatars'
import { racerDisplayName } from '@/lib/racer/names'

import { useRacerLang } from './use-racer-lang'

type Props = {
  player: RacePlayer
  /** The 192 px portrait (the versus screen) instead of the 96 px one (the list). */
  large?: boolean
  className?: string
}

/** A racer's portrait and nickname (in the viewer's language), the whole name: it wraps instead of being cut on a narrow screen; a bot gets a 🤖. */
export default function RacePlayerBadge({ player, large = false, className = '' }: Props): ReactNode {
  const lang = useRacerLang()
  const url = avatarUrl(player.avatar, large)
  return (
    <span className={`flex min-w-0 gap-2 ${large ? 'flex-col items-center text-center' : 'items-center'} ${className}`}>
      {url ? (
        <img
          src={url}
          alt=""
          width={large ? 96 : 40}
          height={large ? 96 : 40}
          className={`shrink-0 rounded-full border border-[var(--color-border)] object-cover ${large ? 'size-24' : 'size-10'}`}
        />
      ) : (
        <span aria-hidden className="shrink-0 text-2xl">
          🏎️
        </span>
      )}
      <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
        {isBotId(player.id) && <span aria-hidden>🤖 </span>}
        {racerDisplayName(player.name, lang)}
      </span>
    </span>
  )
}
