import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PageToc from '@/components/PageToc'
import Card from '@/components/ui/Card'
import { STATS_HUB_GROUPS } from '@/routes/sitemap/stats-hub'

// Lazy-loaded (see App.tsx); shares the `sitemap` pack. Public, no sign-in.
export default function StatsHubRoute(): ReactNode {
  const { t } = useTranslation()

  return (
    <article className="mx-auto w-full max-w-6xl space-y-4">
      <Card>
        <h1 className="mb-2 text-2xl font-bold">
          <span aria-hidden>📈</span> {t('sitemap.hub.title')}
        </h1>
        <p className="mb-3 text-[var(--color-muted)]">{t('sitemap.hub.intro')}</p>
        <PageToc
          items={STATS_HUB_GROUPS.map(group => ({
            id: group.id,
            label: `${group.icon} ${t(`sitemap.hub.group.${group.id}`)}`
          }))}
        />
      </Card>

      {STATS_HUB_GROUPS.map(group => (
        <Card key={group.id} id={group.id} className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="text-lg font-semibold">
              <span aria-hidden>{group.icon}</span> {t(`sitemap.hub.group.${group.id}`)}
            </h2>
            <p className="text-sm text-[var(--color-muted)]">{t(`sitemap.hub.group.${group.id}.desc`)}</p>
          </div>

          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {group.items.map(item => (
              <li
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]/40 p-3 text-sm transition-colors hover:border-[var(--color-primary)]"
              >
                <Link viewTransition to={item.to} className="font-medium text-[var(--color-primary-text)]">
                  <span aria-hidden>{item.icon}</span> <span className="underline">{t(item.titleKey)}</span>
                </Link>
                <p className="text-[var(--color-muted)]">{t(`sitemap.hub.item.${item.id}`)}</p>
                {item.tabs && (
                  <ul className="flex flex-wrap gap-1.5">
                    {item.tabs.map(tab => (
                      <li key={tab.id}>
                        <Link
                          viewTransition
                          to={tab.to}
                          className="rounded-full border border-[var(--color-border)] px-2.5 py-0.5 text-xs hover:border-[var(--color-primary)]"
                        >
                          {t(`sitemap.hub.tab.${tab.id}`)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <code className="mt-auto text-xs break-all text-[var(--color-muted)]">{item.to}</code>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </article>
  )
}
