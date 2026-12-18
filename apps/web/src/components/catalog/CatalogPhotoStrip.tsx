import { useState } from 'react'
import type { ReactNode } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { resolveVehicleKind } from '@carplates/shared'
import type { WikiImage } from '@carplates/shared'

import PhotoZoomDialog from '@/components/PhotoZoomDialog'
import VehicleKindPlaceholder from '@/components/VehicleKindPlaceholder'
import Skeleton from '@/components/ui/Skeleton'
import { cn } from '@/lib/cn'
import { showcaseImageQuery, wikiImageQuery } from '@/lib/queries'

import { photoYears } from './CatalogPhotoStrip.helpers'

type Props = {
  brand: string
  model: string
  /** Names the photos for screen readers, e.g. "Nissan Primera". */
  label: string
  /** Raw registry kind of the model; picks the placeholder when no photo exists (the catalog is passenger-only, so the fallback is passenger). */
  kind?: string | null
  yearMin: number | null | undefined
  yearMax: number | null | undefined
}

/** One tile: a fixed share of the row on mobile (a single scrolling line, the next photo peeking), a grid cell from sm up. */
const TILE = 'w-[46%] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:shrink'

/** `year` is null for the general model photo (the fallback when no model year has its own). */
type Shot = { year: number | null; image: WikiImage }
/** `shot: null` is a skeleton; `leaving` is one whose slot came back empty and is fading out. */
type Slot = { key: string; shot: Shot | null; leaving?: boolean }

/**
 * A few photos of the model on top of its catalog page, newest to oldest: one per model year spread over the
 * registry's year range (the hero lookup, exact year only). A year with no photo, an error or a failed image drops out; when no year has one,
 * the model's general photo (any year) stands in, and with no photo at all the grey kind placeholder ("no photo").
 */
export default function CatalogPhotoStrip({ brand, model, label, kind, yearMin, yearMax }: Props): ReactNode {
  const { t } = useTranslation()
  const years = photoYears(yearMin, yearMax)
  const results = useQueries({ queries: years.map(year => showcaseImageQuery(brand, model, year)) })
  // Settled with no exact-year photo anywhere: ask for the model's general photo instead of showing nothing.
  const noneByYear = results.every(res => !res.isPending && !res.data?.image)
  const fallback = useQuery({ ...wikiImageQuery(brand, model, null), enabled: noneByYear })
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const [zoomed, setZoomed] = useState<string | null>(null)
  // Fixed at mount: true only when the first render had skeletons to animate away.
  const [wasPending] = useState(() => results.some(res => res.isPending))

  const seen = new Set<string>()
  const photos: Shot[] = []
  // One slot per year, in order: a pending year shows a skeleton, so the row keeps its size while photos arrive.
  const slots = results.map((res, i): Slot | null => {
    const image = res.data?.image
    const year = years[i]
    if (res.isPending) return { key: `wait-${i}`, shot: null }
    // A slot that was a skeleton and came back empty fades out instead of snapping away (not on a cache hit: nothing was shown).
    if (!image) return wasPending && year != null ? { key: `gone-${i}`, shot: null, leaving: true } : null
    if (year == null || failed.has(image.url) || seen.has(image.url)) return null
    seen.add(image.url)
    const shot: Shot = { year, image }
    photos.push(shot)
    return { key: image.url, shot }
  })
  const general = noneByYear ? fallback.data?.image : null
  if (general && !failed.has(general.url)) {
    const shot: Shot = { year: null, image: general }
    photos.push(shot)
    slots.push({ key: general.url, shot })
  }
  if (noneByYear && fallback.isPending) slots.push({ key: 'wait-general', shot: null })
  const waiting = slots.some(slot => slot?.shot === null && !slot.leaving)
  if (photos.length === 0 && !waiting) {
    return (
      <div className="h-48 w-full sm:h-64">
        <VehicleKindPlaceholder kind={resolveVehicleKind(kind) ?? 'passenger'} />
      </div>
    )
  }

  const zoomedIndex = photos.findIndex(p => p.image.url === zoomed)
  const step = (delta: number): void => {
    const next = photos[(Math.max(zoomedIndex, 0) + delta + photos.length) % photos.length]
    if (next) setZoomed(next.image.url)
  }

  return (
    <section aria-label={t('catalog.photos')}>
      <ul className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-4 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
        {slots.map(slot => {
          if (!slot) return null
          if (!slot.shot) {
            return (
              <li key={slot.key} className={cn(TILE, slot.leaving && 'animate-skeleton-leave')} aria-hidden>
                <Skeleton className="aspect-[4/3] w-full rounded-lg" />
                <p className="mt-0.5 h-3.5" />
              </li>
            )
          }
          const { year, image } = slot.shot
          const n = photos.indexOf(slot.shot) + 1
          return (
            <PhotoTile
              key={slot.key}
              image={image}
              year={year}
              alt={year == null ? label : `${label} ${year}`}
              openLabel={t('wiki.photoOpen', { n, total: photos.length })}
              eager={n <= 2}
              onOpen={() => setZoomed(image.url)}
              onFail={() => setFailed(prev => new Set(prev).add(image.url))}
            />
          )
        })}
      </ul>

      {zoomed && zoomedIndex >= 0 && (
        <PhotoZoomDialog
          url={zoomed}
          candidates={[]}
          active={null}
          onClose={() => setZoomed(null)}
          onPrev={photos.length > 1 ? () => step(-1) : undefined}
          onNext={photos.length > 1 ? () => step(1) : undefined}
          position={{ n: zoomedIndex + 1, total: photos.length }}
        />
      )}
    </section>
  )
}

type TileProps = {
  image: WikiImage
  year: number | null
  alt: string
  openLabel: string
  eager: boolean
  onOpen: () => void
  onFail: () => void
}

/** One photo: a pulsing block until it has decoded, then it scales and fades in (opacity + transform only, so the GPU does it). */
function PhotoTile({ image, year, alt, openLabel, eager, onOpen, onFail }: TileProps): ReactNode {
  const [loaded, setLoaded] = useState(false)
  const credit = [image.attribution?.author, image.attribution?.license].filter(Boolean).join(', ')

  return (
    <li className={TILE}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[var(--color-border)]/30">
        {!loaded && <Skeleton className="absolute inset-0 rounded-lg" />}
        <button type="button" onClick={onOpen} aria-label={openLabel} className="block h-full w-full cursor-zoom-in">
          <img
            src={image.url}
            alt={alt}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={onFail}
            className={cn(
              'h-full w-full transform-gpu object-cover will-change-[transform,opacity]',
              'transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none',
              loaded ? 'scale-100 opacity-100' : 'scale-105 opacity-0'
            )}
          />
        </button>
        <span
          className={cn(
            'pointer-events-none absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-xs font-medium text-white',
            'transition-opacity duration-500 motion-reduce:transition-none',
            loaded ? 'opacity-100' : 'opacity-0'
          )}
        >
          {year}
        </span>
      </div>
      {/* Always rendered at a fixed height (even with no credit) so the tile never changes size when the photo lands. */}
      <p
        className={cn(
          'mt-0.5 h-3.5 truncate text-[0.625rem] leading-3.5 text-[var(--color-muted)]',
          'transition-opacity duration-500 motion-reduce:transition-none',
          loaded ? 'opacity-100' : 'opacity-0'
        )}
        title={credit || undefined}
      >
        {credit}
      </p>
    </li>
  )
}
