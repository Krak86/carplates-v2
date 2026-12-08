import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { NewsItem } from '@carplates/shared'

import NewsCard from '@/components/NewsCard'
import { announce } from '@/store/announcer-store'

type Props = {
  items: NewsItem[]
}

// Seconds each card takes to cross — the loop speed stays constant however many items there are.
const SECONDS_PER_CARD = 14

/**
 * Homepage strip of the latest headlines that scrolls itself, endlessly and smoothly (a CSS-only loop over two copies
 * of the list). Pauses on hover / focus and with its own button; paused (the start state under reduced motion) it is a
 * plain horizontally scrollable row.
 */
export default function NewsTicker({ items }: Props): ReactNode {
  const { t } = useTranslation()
  // Reduced motion starts paused (WCAG 2.2.2); the button resumes it.
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  if (!items.length) return null

  const handleToggle = (): void => {
    setPaused(!paused)
    announce(t(paused ? 'a11y.tickerPlayed' : 'a11y.tickerPaused'))
  }

  return (
    <section aria-label={t('news.latest')} className="w-full rounded-xl bg-[var(--color-surface)]/20 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
        <h2 className="text-lg font-semibold">
          <span aria-hidden>📰</span> {t('news.latest')}
        </h2>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            aria-pressed={paused}
            onClick={handleToggle}
            className="rounded-md border border-[var(--color-border)] px-2 py-0.5 text-sm hover:bg-[var(--color-surface)]"
          >
            {paused ? t('a11y.tickerPlay') : t('a11y.tickerPause')}
          </button>

          <Link viewTransition to="/news" className="text-sm text-[var(--color-primary)] underline hover:no-underline">
            {t('news.more')} →
          </Link>
        </div>
      </div>

      <div className="news-marquee" data-paused={paused ? '' : undefined}>
        <ul className="news-track" style={{ animationDuration: `${items.length * SECONDS_PER_CARD}s` }}>
          {[false, true].flatMap(decorative =>
            items.map(item => (
              <li key={`${decorative ? 'copy' : 'main'}-${item.url}`} className="contents">
                <NewsCard item={item} decorative={decorative} />
              </li>
            ))
          )}
        </ul>
      </div>

      <p className="mt-1.5 px-1 text-xs text-[var(--color-muted)]">{t('news.disclaimer')}</p>
    </section>
  )
}
