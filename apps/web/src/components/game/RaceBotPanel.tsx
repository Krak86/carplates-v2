import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BOT_LEVELS, type BotLevel } from '@/lib/racer/bot'

type Props = {
  onPractice: (level: BotLevel) => void
  /** False while a challenge is out or a race is matched. */
  disabled: boolean
  /** Nobody else is online: the panel is the way to race right now. */
  lonely: boolean
}

/** "Practice vs a bot": one button per level; the race runs in the browser (no server, no waiting for a player). */
export default function RaceBotPanel({ onPractice, disabled, lonely }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <section
      aria-label={t('raceVs.bot.title')}
      className={`flex flex-col gap-2 rounded-lg border p-3 ${lonely ? 'border-[var(--color-primary)]' : 'border-[var(--color-border)]'}`}
    >
      <h3 className="font-semibold">
        <span aria-hidden>🤖</span> {t('raceVs.bot.title')}
      </h3>
      <p className="text-xs text-[var(--color-muted)]">{t('raceVs.bot.hint')}</p>
      <div className="flex flex-wrap gap-2">
        {BOT_LEVELS.map(level => (
          <button
            key={level}
            type="button"
            disabled={disabled}
            onClick={() => onPractice(level)}
            title={t(`raceVs.bot.${level}Hint`)}
            className="cursor-pointer rounded-full bg-[var(--color-primary)] px-3 py-1 text-sm font-semibold text-[var(--color-primary-fg)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t(`raceVs.bot.${level}`)}
          </button>
        ))}
      </div>
    </section>
  )
}
