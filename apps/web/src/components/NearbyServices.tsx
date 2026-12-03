import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import ThirdPartyNote from '@/components/ThirdPartyNote'
import {
  DEFAULT_NEARBY_CATEGORY,
  NEARBY_CATEGORIES,
  NEARBY_CATEGORY_ICON,
  nearbyQueryKey,
  parseNearbyCategory
} from '@/components/NearbyServices.helpers'
import type { NearbyCategory } from '@/components/NearbyServices.helpers'
import SectionInfo from '@/components/SectionInfo'
import SectionHeader from '@/components/SectionHeader'
import ShareButton from '@/components/ShareButton'
import { useNearbyLocationActions } from '@/components/use-nearby-location-actions'
import { cn } from '@/lib/cn'
import { EMBED_REFERRER_POLICY, EMBED_SANDBOX } from '@/lib/iframe-sandbox'
import { nearbyEmbedUrl, nearbyMapsUrl } from '@/lib/maps'
import { scrollElementIntoView } from '@/lib/share-section'

type Props = {
  brand: string | null
}

/** Google Maps search for mechanics / brand dealers / insurance agents around the user's current location. */
export default function NearbyServices({ brand }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const [searchParams] = useSearchParams()
  const isSharedNearby = searchParams.get('section') === 'nearby'
  const [open, setOpen] = useState(() => isSharedNearby)
  const [category, setCategory] = useState<NearbyCategory>(() =>
    isSharedNearby ? parseNearbyCategory(searchParams.get('tab')) : DEFAULT_NEARBY_CATEGORY
  )
  // The Google Maps iframe sends the visitor's IP to Google: opening the section by hand is the consent,
  // a shared link (`?section=nearby`) opens it without one and asks via the button instead.
  const [mapAllowed, setMapAllowed] = useState(false)
  const sectionRef = useRef<HTMLDivElement>(null)
  const { status, coords, handleRequestLocation } = useNearbyLocationActions()
  const query = t(nearbyQueryKey(category, brand), { brand })
  const canRetry = status === 'denied' || status === 'unavailable' || status === 'idle'

  const handleToggle = (): void => {
    const next = !open
    setOpen(next)
    if (next) setMapAllowed(true)
    // Opening is the user gesture the permission prompt is tied to.
    if (next && (status === 'idle' || status === 'unavailable')) handleRequestLocation()
  }

  useEffect(() => {
    if (!isSharedNearby) return
    if (sectionRef.current) scrollElementIntoView(sectionRef.current)
    // A shared link opens the section without a click, so ask for the location here.
    if (status === 'idle') handleRequestLocation()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot on mount
  }, [isSharedNearby])

  return (
    <div ref={sectionRef} className="mt-3 border-t border-[var(--color-border)] pt-3">
      <SectionHeader
        icon="📍"
        title={t('nearby.title')}
        info={<SectionInfo section="nearby" title={t('nearby.title')} />}
        actions={
          <ShareButton section="nearby" tab={category} label={t('share.button', { section: t('nearby.title') })} />
        }
        open={open}
        onToggle={handleToggle}
        showLabel={t('nearby.show')}
        hideLabel={t('nearby.hide')}
      />

      <div
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-in-out',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}
      >
        <div className="overflow-hidden">
          <div className="mt-3 space-y-2">
            <div role="group" aria-label={t('nearby.title')} className="flex flex-wrap gap-1.5">
              {NEARBY_CATEGORIES.map(c => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors',
                    category === c
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-fg)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)]/20 hover:border-[var(--color-primary)]'
                  )}
                >
                  <span aria-hidden>{NEARBY_CATEGORY_ICON[c]}</span>
                  {t(`nearby.category.${c}`)}
                </button>
              ))}
            </div>

            {status === 'locating' && <p className="text-base text-[var(--color-muted)]">{t('nearby.locating')}</p>}
            {status === 'denied' && <p className="text-base text-[var(--color-muted)]">{t('nearby.denied')}</p>}
            {status === 'unavailable' && (
              <p className="text-base text-[var(--color-muted)]">{t('nearby.unavailable')}</p>
            )}
            {status === 'unsupported' && (
              <p className="text-base text-[var(--color-muted)]">{t('nearby.unsupported')}</p>
            )}

            {status !== 'ready' && canRetry && (
              <button
                type="button"
                onClick={handleRequestLocation}
                className="rounded-full bg-[var(--color-surface)]/20 px-3 py-1 text-sm text-[var(--color-primary)] underline hover:no-underline"
              >
                {t('nearby.useLocation')}
              </button>
            )}

            {open && coords && !mapAllowed && (
              <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-md border border-[var(--color-border)] p-4 text-center">
                <button
                  type="button"
                  onClick={() => setMapAllowed(true)}
                  className="rounded-lg bg-[var(--color-primary)]/10 px-3 py-1 text-[var(--color-primary-text)] hover:bg-[var(--color-primary)]/20"
                >
                  {t('nearby.loadMap')}
                </button>
                <p className="text-sm text-[var(--color-muted)]">
                  <ThirdPartyNote provider="Google" />
                </p>
              </div>
            )}

            {open && coords && mapAllowed && (
              <iframe
                key={`${category}-${coords.lat}-${coords.lng}`}
                title={t('nearby.mapTitle', { query })}
                src={nearbyEmbedUrl(query, coords, i18n.language)}
                loading="lazy"
                allowFullScreen
                sandbox={EMBED_SANDBOX}
                referrerPolicy={EMBED_REFERRER_POLICY}
                className="aspect-video w-full rounded-md border border-[var(--color-border)]"
              />
            )}

            <div className="flex items-center justify-between gap-2 text-sm text-[var(--color-muted)]">
              <span>{t('nearby.source')}</span>
              <a
                href={nearbyMapsUrl(query, coords)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 text-[var(--color-primary)]"
              >
                <span className="underline">{t('nearby.openInMaps')}</span>
                <span aria-hidden>↗</span>
                <span className="sr-only">{t('field.opensNewTab')}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
