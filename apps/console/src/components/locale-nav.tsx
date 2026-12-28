import 'server-only'
import Link from 'next/link'

import { PREVIEW_LOCALES } from '@/lib/stories'
import type { PreviewLocale } from '@/lib/stories'
import { cn } from '@/lib/utils'

/** The CMS locales as links (a plain navigation: switching locale only reads, so prefetching it is harmless). */
export function LocaleNav({
  current,
  hrefFor
}: {
  current: PreviewLocale
  hrefFor: (locale: PreviewLocale) => string
}) {
  return (
    <nav aria-label="Story locale" className="flex gap-1 text-sm">
      {PREVIEW_LOCALES.map(locale => (
        <Link
          key={locale}
          href={hrefFor(locale)}
          aria-current={locale === current ? 'page' : undefined}
          className={cn(
            'rounded-md border px-2.5 py-1 uppercase',
            locale === current ? 'bg-secondary text-secondary-foreground font-medium' : 'text-muted-foreground'
          )}
        >
          {locale}
        </Link>
      ))}
    </nav>
  )
}
