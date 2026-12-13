import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import Card from '@/components/ui/Card'

const LINKS = [
  { to: '/stats', icon: '📊', key: 'nav.stats' },
  { to: '/fuel', icon: '🌿', key: 'nav.fuel' },
  { to: '/safety', icon: '🛡️', key: 'nav.safety' },
  { to: '/road-safety', icon: '🛣️', key: 'nav.roadSafety' },
  { to: '/wanted', icon: '🚨', key: 'nav.wanted' },
  { to: '/auctions', icon: '🔨', key: 'nav.auctions' }
] as const

/** Home page: points from the plate / VIN search to the statistics pages and their hub. */
export default function StatsHubTeaser(): ReactNode {
  const { t } = useTranslation()

  return (
    <Card className="w-full max-w-6xl space-y-3">
      <div>
        <h2 className="text-lg font-semibold">
          <span aria-hidden>📈</span> {t('home.statsHub.title')}
        </h2>
        <p className="text-sm text-[var(--color-muted)]">{t('home.statsHub.text')}</p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {LINKS.map(link => (
          <li key={link.to}>
            <Link
              viewTransition
              to={link.to}
              className="flex items-center gap-1.5 rounded-full border border-[var(--color-border)] px-3 py-1 text-sm hover:border-[var(--color-primary)]"
            >
              <span aria-hidden>{link.icon}</span> {t(link.key)}
            </Link>
          </li>
        ))}
        <li>
          <Link
            viewTransition
            to="/statistics"
            className="flex items-center gap-1.5 rounded-full bg-[var(--color-primary)]/15 px-3 py-1 text-sm font-medium text-[var(--color-primary-text)]"
          >
            {t('home.statsHub.all')} →
          </Link>
        </li>
      </ul>
    </Card>
  )
}
