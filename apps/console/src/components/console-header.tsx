import 'server-only'
import Link from 'next/link'

import { signOut } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { SITE_ADMIN_URL } from '@/lib/site'
import { cn } from '@/lib/utils'

const PAGES = [
  { id: 'dashboard', href: '/', label: 'Dashboard' },
  { id: 'curation', href: '/curation', label: 'Curation' },
  { id: 'preview', href: '/preview', label: 'Story preview' }
] as const

export type ConsolePage = (typeof PAGES)[number]['id']

/** Title, page links and the signed-in admin with the sign-out button; every console page renders it after its session check. */
export function ConsoleHeader({ email, current }: { email: string; current: ConsolePage }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Cars UA console</h1>
        <nav aria-label="Console pages" className="flex gap-4 text-sm">
          {PAGES.map(page => (
            <Link
              key={page.id}
              href={page.href}
              aria-current={page.id === current ? 'page' : undefined}
              className={cn(
                'underline-offset-4 hover:underline',
                page.id === current ? 'font-medium' : 'text-muted-foreground'
              )}
            >
              {page.label}
            </Link>
          ))}
          {/* Another app on another host, so a plain anchor. */}
          <a href={SITE_ADMIN_URL} className="text-muted-foreground underline-offset-4 hover:underline">
            Site admin ↗
          </a>
        </nav>
      </div>
      <form action={signOut} className="flex items-center gap-3">
        <p className="text-sm">
          Signed in as <span className="font-medium">{email}</span>
        </p>
        <Button type="submit" variant="outline" size="sm">
          Sign out
        </Button>
      </form>
    </header>
  )
}
