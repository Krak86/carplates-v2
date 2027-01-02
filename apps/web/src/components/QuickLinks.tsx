import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

const ROWS = [
  [
    { to: '/history', icon: '🕘', key: 'history.viewLink' },
    { to: '/favorites', icon: '⭐', key: 'favorites.viewLink' },
    { to: '/compare', icon: '⚖️', key: 'nav.compare' }
  ],
  [
    { to: '/stats', icon: '📊', key: 'stats.viewLink' },
    { to: '/fuel', icon: '⛽', key: 'fuel.viewLink' },
    { to: '/safety', icon: '🛡️', key: 'safety.viewLink' },
    { to: '/cars', icon: '🚗', key: 'catalog.browseLink' },
    { to: '/showroom', icon: '🎬', key: 'nav.showroom' }
  ]
] as const

const LEGAL_LINKS = [
  { to: '/install', key: 'install.heading' },
  { to: '/mcp', key: 'nav.mcp' },
  { to: '/privacy', key: 'legal.privacy.heading' },
  { to: '/terms', key: 'legal.terms.heading' },
  { to: '/contact', key: 'contact.footerLink' },
  { to: '/sitemap', key: 'nav.sitemap' },
  { to: '/data-status', key: 'nav.dataStatus' },
  { to: '/discuss', key: 'report.footer' },
  { to: '/releases#feed', key: 'releases.feed.link' }
] as const

/** Shortcut links shown at the bottom of every page. */
export default function QuickLinks(): ReactNode {
  const { t } = useTranslation()
  const year = new Date().getFullYear()

  return (
    <nav aria-label={t('a11y.footerLinks')} className="flex flex-col items-center gap-3 px-4 pb-6 md:pb-8">
      {ROWS.map(row => (
        <div key={row[0].to} className="flex flex-wrap justify-center gap-3">
          {row.map(link => (
            <Link
              viewTransition
              key={link.to}
              to={link.to}
              className="flex items-center gap-1.5 rounded-full bg-[var(--color-surface)]/20 px-3 py-1 text-sm text-[var(--color-primary)]"
            >
              <span aria-hidden className="no-underline">
                {link.icon}
              </span>
              <span className="underline hover:no-underline">{t(link.key)}</span>
            </Link>
          ))}
        </div>
      ))}

      <div className="flex flex-wrap justify-center gap-3 text-xs text-[var(--color-muted)]">
        {LEGAL_LINKS.map(link => (
          <Link key={link.to} viewTransition to={link.to} className="underline hover:text-[var(--color-fg)]">
            {t(link.key)}
          </Link>
        ))}
      </div>

      <p className="text-xs text-[var(--color-muted)]">
        <Link viewTransition to="/contact" className="hover:text-[var(--color-fg)] hover:underline">
          {t('footer.copyright', { year })}
        </Link>{' '}
        <span>{__APP_VERSION__}</span>
      </p>
    </nav>
  )
}
