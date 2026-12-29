import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useSearchParams } from 'react-router'

import AccountNav from '@/components/auth/AccountNav'
import { useSession } from '@/components/auth/use-session'
import Spinner from '@/components/ui/Spinner'
import { CMS_ADMIN_URL, CONSOLE_URL, LANDING_URL, WP_ADMIN_URL } from '@/lib/api'
import { cn } from '@/lib/cn'
import AdminLinksTab from '@/routes/admin/AdminLinksTab'
import AdminLogsTab from '@/routes/admin/logs/AdminLogsTab'
import AdminChatQualityTab from '@/routes/admin/quality/AdminChatQualityTab'
import AdminServerTab from '@/routes/admin/AdminServerTab'
import AdminStatsTab from '@/routes/admin/AdminStatsTab'
import AdminUsersTab from '@/routes/admin/AdminUsersTab'
import AdminVectorsTab from '@/routes/admin/vectors/AdminVectorsTab'

const ADMIN_TABS = ['users', 'stats', 'server', 'logs', 'vectors', 'quality', 'links'] as const
type AdminTab = (typeof ADMIN_TABS)[number]
const DEFAULT_TAB: AdminTab = 'users'

// Each card shows the official mark of the app's framework.
const ADMIN_APPS = [
  { id: 'ng', logo: '/icons/apps/angular.svg', href: '/admin-ng/' },
  { id: 'vue', logo: '/icons/apps/vue.svg', href: '/admin-vue/' },
  { id: 'console', logo: '/icons/apps/next.ico', href: CONSOLE_URL },
  { id: 'cms', logo: '/icons/apps/strapi.svg', href: CMS_ADMIN_URL },
  { id: 'landing', logo: '/icons/apps/astro.svg', href: LANDING_URL },
  { id: 'wp', logo: '/icons/apps/wordpress.png', href: WP_ADMIN_URL },
  { id: 'partners', logo: '/icons/apps/dotnet.svg', href: '/partners' }
] as const

const isTab = (value: string | null): value is AdminTab => ADMIN_TABS.some(tab => tab === value)

// Lazy-loaded (see App.tsx). The API enforces the role too (AdminGuard); this check is only for the UI.
export default function AdminRoute(): ReactNode {
  const { t } = useTranslation()
  const { isAdmin, isPending } = useSession()
  const [searchParams, setSearchParams] = useSearchParams()

  if (isPending) return <Spinner />
  if (!isAdmin) return <Navigate to="/" replace />

  const requested = searchParams.get('tab')
  const tab = isTab(requested) ? requested : DEFAULT_TAB

  return (
    <div className="mx-auto w-full max-w-6xl">
      <AccountNav />

      <h1 className="mb-1 text-2xl font-bold">{t('admin.title')}</h1>
      {/* Plain anchors on purpose: /admin-ng/, /admin-vue/ and /partners are separate apps served by Caddy, not routes of this SPA. */}
      {/* The CMS is another host (Cloudflare Access asks for its own login on the first click); the landing (Cloudflare Pages), the console (own sign-in) and the WordPress demo (Access, then its own login) are other hosts too. */}
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ADMIN_APPS.map(app => (
          <a
            key={app.id}
            href={app.href}
            className="group flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 no-underline transition-colors hover:border-(--color-primary) hover:bg-primary/5"
          >
            {app.id === 'wp' ? (
              // The WordPress mark is one dark grey colour: painted with the text colour so it shows on both themes.
              <span
                aria-hidden
                className="size-8 shrink-0 bg-(--color-fg)"
                style={{ maskImage: `url(${app.logo})`, maskSize: 'contain' }}
              />
            ) : (
              // The scheme makes a theme-aware SVG (Astro) follow the app theme, not the OS one.
              <img
                src={app.logo}
                alt=""
                width={32}
                height={32}
                className="size-8 shrink-0 object-contain scheme-light dark:scheme-dark"
              />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t(`admin.${app.id}Title`)}</span>
              <span className="block truncate text-xs text-muted">{t(`admin.${app.id}Hint`)}</span>
            </span>
            <span
              aria-hidden
              className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary-text"
            >
              →
            </span>
          </a>
        ))}
      </div>

      <div role="tablist" className="mb-4 flex flex-wrap gap-2">
        {ADMIN_TABS.map(id => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setSearchParams(id === DEFAULT_TAB ? {} : { tab: id }, { replace: true })}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
              tab === id
                ? 'border-[var(--color-primary)] bg-primary/10 text-[var(--color-primary-text)]'
                : 'border-[var(--color-border)] hover:bg-[var(--color-bg)]'
            )}
          >
            {t(`admin.tabs.${id}`)}
          </button>
        ))}
      </div>

      {/* Keyed by tab so the panel remounts and eases in (opacity + transform only, GPU-composited). */}
      <div key={tab} role="tabpanel" className="animate-row-in space-y-4">
        {tab === 'users' && <AdminUsersTab />}
        {tab === 'stats' && <AdminStatsTab />}
        {tab === 'server' && <AdminServerTab />}
        {tab === 'logs' && <AdminLogsTab />}
        {tab === 'vectors' && <AdminVectorsTab />}
        {tab === 'quality' && <AdminChatQualityTab />}
        {tab === 'links' && <AdminLinksTab />}
      </div>
    </div>
  )
}
