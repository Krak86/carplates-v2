import { Suspense, lazy, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import {
  classifyQuery,
  DEFAULT_WEIGHT_GROUP,
  denormalizePlate,
  isShortSeriesPlate,
  isSovietPlate,
  isUaPlate,
  isVin,
  normalizePlate,
  prozorroDocumentUrl,
  type WeightBoard
} from '@carplates/shared'

import { useSession } from '@/components/auth/use-session'
import LazySection from '@/components/LazySection'
import LoadErrorBoundary from '@/components/LoadErrorBoundary'
import FavoriteButton from '@/components/FavoriteButton'
import AskAssistantLink from '@/components/chat/AskAssistantLink'
import NotFoundInfo from '@/components/NotFoundInfo'
import RiaCheckLink from '@/components/RiaCheckLink'
import PhotoMetaInfo from '@/components/PhotoMetaInfo'
import PhotoWarnings from '@/components/PhotoWarnings'
import { photoMismatch } from '@/components/photo-mismatch'
import PhotoSourcesStrip, { type StripImage } from '@/components/PhotoSourcesStrip'
import PhotoModelGuesses from '@/components/PhotoModelGuesses'
import PhotoThumbnail from '@/components/PhotoThumbnail'
import PlateCandidates from '@/components/PlateCandidates'
import SearchField from '@/components/SearchField'
import Presence from '@/components/ui/Presence'
import { isShareable } from '@/components/share-photo.helpers'
import SharedPhotoNotice from '@/components/SharedPhotoNotice'
import { usePlateRecognition } from '@/components/use-plate-recognition'
import { useSharedPhoto } from '@/components/use-shared-photo'
import { extractVehicleInfo } from '@/components/VinResult.helpers'
import SavedCopyNotice from '@/components/SavedCopyNotice'
import WikiHeroImage from '@/components/WikiHeroImage'
import { MAX_HERO_LOT_PHOTOS } from '@/components/ua-auctions/helpers'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSideCommunity } from '@/hooks/useSideCommunity'
import { useSideWidgetsVisible } from '@/hooks/useSideWidgetsVisible'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/cn'
import { recordVisit } from '@/lib/history-db'
import { hasPendingShare } from '@/lib/pending-share'
import { MAX_DIMENSION } from '@/lib/image'
import {
  auctionLotsQuery,
  historyQuery,
  plateQuery,
  statsTopQuery,
  vinQuery,
  wantedQuery,
  wikiImageQuery
} from '@/lib/queries'
import { specOf } from '@/lib/spec-identity'
import { capture } from '@/lib/telemetry'
import { formatVehicleLabel } from '@/lib/vehicle-label'
import HomeCounters, { HOME_COUNTERS_BOX } from '@/components/HomeCounters'
import StatsHubTeaser from '@/components/StatsHubTeaser'
import HomeFuelSection from '@/routes/stats/HomeFuelSection'
import HomeAuctionsSection from '@/routes/stats/HomeAuctionsSection'
import HomeNewsSection from '@/routes/stats/HomeNewsSection'
import HomeSafetySection from '@/routes/stats/HomeSafetySection'
import HeroSkeleton from '@/components/HeroSkeleton'
import ResultCardSkeleton from '@/components/ResultCardSkeleton'
import HomeStatsSkeleton from '@/routes/stats/HomeStatsSkeleton'
import HomeWantedSection from '@/routes/stats/HomeWantedSection'
import { SEMANTIC_QUERY_PARAM, isFreeTextQuery } from '@/components/semantic/helpers'
import { useSearchAnnouncement } from '@/routes/use-search-announcement'
import { loadPacks } from '@/i18n'
import { lazyWithPacks } from '@/i18n/lazy-with-packs'

// The idle warm-up fetches the card's `vin` pack too, so the first search renders without raw keys.
const loadResultCard = async (): Promise<typeof import('@/components/ResultCard')> => {
  const [module] = await Promise.all([import('@/components/ResultCard'), loadPacks(['vin'])])
  return module
}
const ResultCard = lazy(loadResultCard)
const VinResult = lazyWithPacks(() => import('@/components/VinResult'), 'vin', 'safety')
const SemanticResults = lazy(() => import('@/components/semantic/SemanticResults'))
const TopStatsPanel = lazy(() => import('@/routes/stats/TopStatsPanel'))
const WeightModelsCards = lazy(() => import('@/routes/stats/WeightModelsCards'))

/** Stands in for a missing board (rollup not built yet): renders nothing rather than a half-empty card. */
const EMPTY_WEIGHT_BOARD: WeightBoard = { heaviest: [], lightest: [] }
const NewsWidget = lazy(() => import('@/components/NewsWidget'))
const BlueskyWidget = lazy(() => import('@/components/BlueskyWidget'))
const CommunityWidget = lazy(() => import('@/components/CommunityWidget'))
const StockNewsWidget = lazy(() => import('@/components/StockNewsWidget'))
const NewCarsWidget = lazy(() => import('@/components/NewCarsWidget'))
const StockWidget = lazy(() => import('@/components/StockWidget'))
const PendingShareResume = lazy(() => import('@/components/PendingShareResume'))

export default function SearchRoute(): ReactNode {
  const { t } = useTranslation()
  const params = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { user } = useSession()
  // A sign-in that reloaded the page (email link, Telegram) leaves a parked photo: reopen the share dialog once.
  const [resumeShare, setResumeShare] = useState(() => hasPendingShare())
  const online = useOnlineStatus()
  // Not precached by the service worker (live data), so offline they are never mounted.
  const sideWidgets = useSideWidgetsVisible() && online
  const isHome = useLocation().pathname === '/'

  // The first plate search is the common next step from the home page: fetch the card chunk while the browser is idle
  // so the result doesn't wait for an extra round trip. The module cache makes the later lazy() import free.
  useEffect(() => {
    if (!isHome) return
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = setTimeout(() => void loadResultCard(), 2000)
      return (): void => clearTimeout(timer)
    }
    const id = window.requestIdleCallback(() => void loadResultCard(), { timeout: 4000 })
    return (): void => window.cancelIdleCallback(id)
  }, [isHome])

  const raw = params.query ? decodeURIComponent(params.query) : ''
  const kind = raw ? classifyQuery(raw) : null
  // Free-text fallback: words in `/?q=` on the home page (a plate / VIN stays a path, so `raw` wins and the param is ignored).
  const semanticParam = (searchParams.get(SEMANTIC_QUERY_PARAM) ?? '').replace(/\s+/g, ' ').trim()
  const semanticQ = isHome && !raw && isFreeTextQuery(semanticParam) ? semanticParam : ''

  // Whatever route led here (typed URL, history, photo recognition, old link), the address bar holds the Latin form.
  const latinPlate = raw && isUaPlate(raw) ? denormalizePlate(raw) : null
  const redirectTo = latinPlate && latinPlate !== raw ? `/${encodeURIComponent(latinPlate)}` : null
  const { search, hash } = useLocation()
  useEffect(() => {
    if (redirectTo) void navigate(`${redirectTo}${search}${hash}`, { replace: true })
  }, [redirectTo, search, hash, navigate])
  const isSharedSection = searchParams.has('section')

  const plate = useQuery({ ...plateQuery(raw), enabled: kind === 'plate' })
  const vin = useQuery({ ...vinQuery(raw), enabled: kind === 'vin' })

  const active = kind === 'vin' ? vin : plate
  // Not plate-specific, so it starts with the plate lookup instead of after it — the rank chips need it the moment the card renders.
  const stats = useQuery({ ...statsTopQuery(), enabled: isHome || kind === 'plate' })
  // The "all vehicles" heaviest / lightest board rides on the same small payload as the top panel; undefined while it loads.
  const weightBoard = stats.data ? (stats.data.weightBoards[DEFAULT_WEIGHT_GROUP] ?? EMPTY_WEIGHT_BOARD) : undefined

  // A saved (persisted) result stays renderable when a refetch fails or is paused offline —
  // render off `data`, not `isSuccess`, which a failed background refetch flips to false.
  const hasData = active.data !== undefined
  const showingSavedCopy = hasData && (!online || active.isError)
  const offlineMiss = !!raw && active.isPending && active.fetchStatus === 'paused'

  let linkedValue: string | null = null
  if (kind === 'plate' && plate.data) linkedValue = plate.data.current.vin
  else if (kind === 'vin' && vin.data) linkedValue = vin.data.registry?.plate ?? null

  // Same brand/model + key `ResultCard`/`VinResult` feed their own `useCarHeroImageActions` call —
  // duplicated here (cache-shared, staleTime: Infinity) so the hero slot below can decide
  // whether a wiki image exists without lifting that query out of either result component.
  let wikiHeroVehicle: {
    brand: string | null
    model: string | null
    year: number | null
    rawKind: string | null
    key: string | null
    color: string | null
  } | null = null
  if (kind === 'plate' && plate.data) {
    const c = plate.data.current
    wikiHeroVehicle = {
      brand: c.brand,
      model: c.model,
      year: c.makeYear,
      rawKind: c.kind,
      key: c.vin || plate.data.plate,
      color: c.color
    }
  } else if (kind === 'vin' && vin.data) {
    const vehicle = extractVehicleInfo(vin.data)
    wikiHeroVehicle = {
      brand: vehicle.brand,
      model: vehicle.model,
      year: vehicle.year,
      rawKind: vin.data.registry?.actions[0]?.kind ?? null,
      key: vin.data.vin,
      color: vin.data.registry?.actions[0]?.color ?? null
    }
  }

  // Same keys the auction chip / section use for this card (shared cache, no extra request). Photos of the car's own lots
  // beat the stock model photo in the hero slot; newest lot first, capped so the strip stays short.
  // A registry 404 for a format-valid plate / VIN: the same keys `OtherSourcesFound` uses (shared cache), so a vehicle
  // known only from the wanted lists or an auction lot still names the side widgets' brand.
  const notFound = active.error instanceof ApiError && active.error.status === 404
  const otherKeys = !notFound
    ? null
    : kind === 'plate' && (isUaPlate(raw) || isSovietPlate(raw) || isShortSeriesPlate(raw))
      ? { plate: normalizePlate(raw), vin: null }
      : kind === 'vin' && isVin(raw)
        ? { plate: null, vin: raw.replace(/\s+/g, '').toUpperCase() }
        : null
  const lotKeys =
    kind === 'plate' && plate.data
      ? {
          plate: plate.data.plate,
          vin: plate.data.current.vin && isVin(plate.data.current.vin) ? plate.data.current.vin : null
        }
      : kind === 'vin' && vin.data
        ? { plate: vin.data.registry?.plate ?? null, vin: vin.data.vin }
        : (otherKeys ?? { plate: null, vin: null })
  const lots = useQuery({
    ...auctionLotsQuery(lotKeys.plate, lotKeys.vin),
    enabled: !!lotKeys.plate || !!lotKeys.vin
  }).data?.lots
  const lotPhotos = (lots ?? []).flatMap(l => l.photos ?? []).slice(0, MAX_HERO_LOT_PHOTOS)
  const otherWanted = useQuery({
    ...wantedQuery(otherKeys?.plate ?? null, otherKeys?.vin ?? null),
    enabled: !!otherKeys
  }).data

  // Vehicle for the side widgets only (the hero slot above stays registry-driven: `OtherSourcesFound` draws its own).
  const otherRecords = otherWanted?.records ?? []
  const otherLots = otherKeys ? (lots ?? []) : []
  const otherBrand = [...otherRecords.map(r => r.brand), ...otherLots.map(l => l.make)].find(b => !!b) ?? null
  const otherModel = [...otherRecords.map(r => r.model), ...otherLots.map(l => l.model)].find(m => !!m) ?? null
  const sideVehicle =
    wikiHeroVehicle ??
    (otherBrand ? { brand: otherBrand, model: otherModel, year: otherLots.find(l => !!l.year)?.year ?? null } : null)

  const {
    recognize,
    recognizeVin,
    openShared,
    isPending: isRecognizing,
    progress: photoProgress,
    errorKey: recognizeErrorKey,
    photo,
    dismissPhoto,
    selectCandidate
  } = usePlateRecognition({ currentValue: raw || null, linkedValue })
  // Derived while rendering: the car in the uploaded photo vs the registry record of the plate on screen (null = no clear difference).
  const mismatch =
    photo && kind === 'plate' && plate.data
      ? photoMismatch({
          vehicles: photo.vehicles,
          candidates: photo.candidates,
          currentPlate: raw || null,
          registry: plate.data.current,
          meta: photo.meta
        })
      : null

  // Under an attached photo: the photo first, then the car's other images (lot photos, then the model photo); a click swaps one into the hero.
  // Model photos are model-level data: an upfitter conversion (СКС HI30-ПС) shows its base car (Hyundai i30).
  const heroSpec = specOf(wikiHeroVehicle?.brand, wikiHeroVehicle?.model)
  const wikiPhotoUrl =
    useQuery({
      ...wikiImageQuery(heroSpec.brand ?? '', heroSpec.model ?? '', wikiHeroVehicle?.year ?? null),
      enabled: !!photo && !!(wikiHeroVehicle?.brand || wikiHeroVehicle?.model)
    }).data?.image?.url ?? null
  const photoOthers: StripImage[] = [
    ...lotPhotos.map(id => ({ key: id, src: prozorroDocumentUrl(id) })),
    ...(wikiPhotoUrl ? [{ key: 'wiki', src: wikiPhotoUrl }] : [])
  ]
  // The pick is scoped to the photo it was made on, so a new photo starts on itself.
  const [pick, setPick] = useState<{ photoUrl: string; key: string | null }>({ photoUrl: '', key: null })
  const selectedOther = photo && pick.photoUrl === photo.url ? photoOthers.find(o => o.key === pick.key) : undefined
  // Arrows / zoom navigation wrap around the strip order: attached photo (null), then the others.
  const stripKeys = [null, ...photoOthers.map(o => o.key)]
  const stepPhoto = (step: number): void => {
    if (!photo) return
    const at = stripKeys.indexOf(selectedOther?.key ?? null)
    setPick({ photoUrl: photo.url, key: stripKeys[(at + step + stripKeys.length) % stripKeys.length] ?? null })
  }

  const sharedPhoto = useSharedPhoto(searchParams.get('p'), openShared)

  const community = useSideCommunity(
    sideWidgets && !recognizeErrorKey,
    sideVehicle?.brand ?? undefined,
    sideVehicle?.model ?? null,
    sideVehicle?.year ?? null,
    kind === 'plate'
  )

  useEffect(() => {
    if (!raw || active.isPending) return
    capture(kind === 'vin' ? 'vin_searched' : 'plate_searched', { found: active.isSuccess })

    const record = async (
      visitKind: 'plate' | 'vin',
      value: string,
      label: string | null,
      found = true
    ): Promise<void> => {
      await recordVisit(visitKind, value, label, found)
      await queryClient.invalidateQueries({ queryKey: historyQuery().queryKey })
    }

    if (kind === 'plate' && plate.isSuccess) {
      const c = plate.data.current
      void record(
        'plate',
        plate.data.plate,
        formatVehicleLabel({ brand: c.brand, model: c.model, year: c.makeYear, color: c.color })
      )
    }
    // A 404 for a format-valid plate/VIN is kept too (flagged), so the history shows it was looked up.
    if (active.error instanceof ApiError && active.error.status === 404) {
      if (kind === 'plate' && isUaPlate(raw)) void record('plate', normalizePlate(raw), null, false)
      if (kind === 'vin' && isVin(raw)) void record('vin', raw.replace(/\s+/g, '').toUpperCase(), null, false)
    }
    if (kind === 'vin' && vin.isSuccess) {
      void record('vin', vin.data.vin, null)
    }
  }, [
    raw,
    kind,
    active.isPending,
    active.isSuccess,
    active.error,
    plate.isSuccess,
    plate.data,
    vin.isSuccess,
    vin.data,
    queryClient
  ])

  useEffect(() => {
    if (showingSavedCopy) capture('offline_hit', { kind })
  }, [showingSavedCopy, kind, raw])

  // Title follows the searched value immediately (found or not); the car is appended once loaded.
  let titleCar: string | null = null
  if (kind === 'plate' && plate.data) {
    const c = plate.data.current
    titleCar = formatVehicleLabel({ brand: c.brand, model: c.model, year: c.makeYear, color: null })
  } else if (kind === 'vin' && vin.data) {
    titleCar = formatVehicleLabel({ ...extractVehicleInfo(vin.data), color: null })
  }
  const shownValue = (kind === 'plate' && plate.data?.plate) || (kind === 'vin' && vin.data?.vin) || raw
  const resultTitle = shownValue ? [shownValue, titleCar].filter(Boolean).join(' - ') : null
  useDocumentTitle(resultTitle ?? (semanticQ || null))
  useSearchAnnouncement({
    raw,
    found: hasData ? resultTitle : null,
    notFound,
    failed: active.isError,
    offlineMiss,
    pending: active.isPending
  })

  // Centered only on a pristine page — any input, photo, or recognition error pins the search to the top.
  const isIdle = !raw && !semanticQ && !photo && !recognizeErrorKey
  // The header already shows the vehicle once something is searched or a photo attached — the title steps aside.
  const hideTitle = !!raw || !!semanticQ || !!photo
  const showNotFound = active.isError && !hasData
  // Any attached photo (pending, failed, or resolved) makes the page about that search — homepage stats step aside.
  const showHomeStats = isHome && !photo && !semanticQ

  return (
    <div className="flex min-h-[70vh] flex-col items-center">
      <div
        className={cn(
          'flex w-full flex-col items-center gap-6 transition-[margin-top] duration-500 ease-in-out',
          isIdle ? 'mt-2 md:mt-[18vh]' : 'mt-0'
        )}
      >
        <div className={cn('w-full text-center', isHome && !photo ? 'max-w-2xl' : 'max-w-content')}>
          <div
            aria-hidden={hideTitle}
            inert={hideTitle}
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none',
              hideTitle ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="mb-3 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                <h1 className="text-2xl font-bold">{t('app.title')}</h1>
                <p className="rounded bg-[var(--color-surface)]/20 px-1.5 py-0.5 text-sm text-[var(--color-fg)]">
                  {t('app.tagline')}
                </p>
              </div>
            </div>
          </div>
          {/* The visible title steps aside once something is searched; the page keeps one <h1> (WCAG 2.4.6, 1.3.1). */}
          {hideTitle && (
            <h1 className="sr-only">
              {shownValue ? [shownValue, titleCar].filter(Boolean).join(' - ') : semanticQ || t('app.title')}
            </h1>
          )}
          <SearchField
            initialValue={raw || semanticQ}
            autoFocus={!isSharedSection}
            showHint={isIdle && isHome}
            isRecognizing={isRecognizing}
            onPickPhoto={recognize}
            onPickVinPhoto={recognizeVin}
          />
        </div>

        {semanticQ && (
          <LoadErrorBoundary compact>
            <Suspense fallback={null}>
              <SemanticResults q={semanticQ} />
            </Suspense>
          </LoadErrorBoundary>
        )}

        {/* Over the hero photo when there is one (no layout shift); in the flow only when no hero is shown. */}
        {showingSavedCopy && (photo || recognizeErrorKey || !wikiHeroVehicle) && (
          <SavedCopyNotice updatedAt={active.dataUpdatedAt} />
        )}

        {resumeShare && user && (
          <Suspense fallback={null}>
            <PendingShareResume onDone={() => setResumeShare(false)} />
          </Suspense>
        )}
        <Presence show={!!photo}>
          {photo && (
            <PhotoThumbnail
              url={selectedOther?.src ?? photo.url}
              candidates={selectedOther ? [] : photo.candidates}
              clashBox={selectedOther ? null : mismatch?.box}
              active={raw || null}
              pending={isRecognizing}
              progress={photo.shared ? undefined : photoProgress}
              shareFile={!selectedOther && isShareable(photo, photo.candidates.length) ? photo.file : null}
              onClose={dismissPhoto}
              onPrev={photoOthers.length > 0 ? () => stepPhoto(-1) : undefined}
              onNext={photoOthers.length > 0 ? () => stepPhoto(1) : undefined}
              position={
                photoOthers.length > 0
                  ? { n: stripKeys.indexOf(selectedOther?.key ?? null) + 1, total: stripKeys.length }
                  : undefined
              }
            />
          )}
        </Presence>
        <Presence show={!!photo && !recognizeErrorKey && photoOthers.length > 0}>
          {photo && (
            <PhotoSourcesStrip
              attachedUrl={photo.url}
              others={photoOthers}
              selectedKey={selectedOther?.key ?? null}
              onSelect={key => setPick({ photoUrl: photo.url, key })}
            />
          )}
        </Presence>
        {sharedPhoto.expired && !photo && <SharedPhotoNotice />}
        {photo?.shared && sharedPhoto.meta && <SharedPhotoNotice expiresAt={sharedPhoto.meta.expiresAt} />}
        <Presence show={!!photo?.meta && photo.mode === 'plate'}>
          {photo?.meta && <PhotoMetaInfo meta={photo.meta} />}
        </Presence>
        <Presence show={!!photo}>
          {photo && (
            <PhotoWarnings
              meta={photo.meta}
              maxDimension={MAX_DIMENSION}
              showAccuracy={photo.settled && photo.candidates.length > 0}
              mode={photo.mode}
              mismatch={mismatch}
            />
          )}
        </Presence>
        <Presence show={!!photo && photo.mode === 'plate' && photo.plateSecs != null && photo.candidates.length > 0}>
          <p className="w-full max-w-content text-xs text-[var(--color-muted)]">
            {t('photo.tookPlate', { s: photo?.plateSecs })}
          </p>
        </Presence>
        {/* The hero needs brand/model from the plate/VIN answer: until then a same-size placeholder holds its slot. */}
        {!photo && !recognizeErrorKey && !wikiHeroVehicle && !!raw && active.isPending && !offlineMiss && (
          <HeroSkeleton />
        )}
        {!photo && !recognizeErrorKey && wikiHeroVehicle && (
          <WikiHeroImage
            brand={heroSpec.brand}
            model={heroSpec.model}
            year={wikiHeroVehicle.year}
            rawKind={wikiHeroVehicle.rawKind}
            vehicleKey={wikiHeroVehicle.key}
            color={wikiHeroVehicle.color}
            lotPhotos={lotPhotos}
            savedCopyAt={showingSavedCopy ? active.dataUpdatedAt : null}
          />
        )}
        <Presence show={!!photo && photo.candidates.length > 1}>
          {photo && <PlateCandidates candidates={photo.candidates} active={raw || null} onSelect={selectCandidate} />}
        </Presence>

        {!recognizeErrorKey && kind === 'plate' && plate.data && (
          <Suspense fallback={<ResultCardSkeleton />}>
            <ResultCard data={plate.data} />
          </Suspense>
        )}
        {!recognizeErrorKey && kind === 'vin' && vin.data && (
          <Suspense fallback={<ResultCardSkeleton />}>
            <VinResult data={vin.data} />
          </Suspense>
        )}

        {raw && active.isPending && !offlineMiss && <ResultCardSkeleton />}

        {offlineMiss && (
          <p className="rounded bg-[var(--color-surface)]/20 px-1.5 py-0.5 text-[var(--color-muted)]">
            {t('offline.notSaved', { value: raw })}
          </p>
        )}

        <Presence show={showNotFound}>
          {notFound && kind === 'plate' ? (
            <NotFoundInfo value={raw} hasAttachedPhoto={!!photo} />
          ) : (
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-2">
                <p className="rounded bg-[var(--color-surface)]/20 px-1.5 py-0.5 text-[var(--color-muted)]">
                  {notFound ? t('result.noResults', { value: raw }) : t('result.error')}
                </p>
                {notFound && kind === 'vin' && (
                  <FavoriteButton kind="vin" value={raw.replace(/\s+/g, '').toUpperCase()} label={null} />
                )}
              </div>

              {notFound && kind === 'vin' && <RiaCheckLink kind="vin" value={raw.replace(/\s+/g, '').toUpperCase()} />}
              {notFound && kind === 'vin' && (
                <AskAssistantLink question={t('chat.ask.q.notFoundVin')} className="mt-2" />
              )}
            </div>
          )}
        </Presence>

        <Presence show={!!recognizeErrorKey}>
          <p className="w-full max-w-content rounded-md bg-[var(--color-surface)]/20 px-3 py-2 text-center text-[var(--color-muted)]">
            {recognizeErrorKey ? t(recognizeErrorKey) : null}
          </p>
        </Presence>

        <Presence show={recognizeErrorKey === 'recognize.noPlate' && !!photo && photo.modelCars.length > 0}>
          {photo && <PhotoModelGuesses cars={photo.modelCars} secs={photo.modelSecs} />}
        </Presence>

        <Presence show={showHomeStats && online}>
          <LazySection fallback={<div aria-hidden className={HOME_COUNTERS_BOX} />}>
            <HomeCounters />
          </LazySection>
        </Presence>

        <Presence show={showHomeStats}>
          <StatsHubTeaser />
        </Presence>

        <Presence show={showHomeStats && !stats.isError && (online || !!stats.data)}>
          {!stats.data ? (
            <HomeStatsSkeleton variant="top" />
          ) : (
            <LoadErrorBoundary compact>
              <Suspense fallback={<HomeStatsSkeleton variant="top" />}>
                <div className="section-vt w-full max-w-6xl">
                  <TopStatsPanel stats={stats.data} />
                </div>
              </Suspense>
            </LoadErrorBoundary>
          )}
        </Presence>

        {/* Below the fold: each section's query and chunk start only once it nears the viewport (LazySection). */}
        <Presence show={showHomeStats}>
          <LazySection fallback={<HomeStatsSkeleton variant="models" />}>
            <HomeFuelSection />
          </LazySection>
        </Presence>

        <Presence show={showHomeStats}>
          <LazySection fallback={<HomeStatsSkeleton variant="models" />}>
            <HomeSafetySection />
          </LazySection>
        </Presence>

        <Presence show={showHomeStats && !stats.isError && (stats.data ? !!weightBoard?.heaviest.length : online)}>
          <LazySection fallback={<HomeStatsSkeleton variant="models" />}>
            {weightBoard ? (
              <LoadErrorBoundary compact>
                <div className="section-vt w-full max-w-6xl">
                  <WeightModelsCards board={weightBoard} showGroup />
                </div>
              </LoadErrorBoundary>
            ) : (
              <HomeStatsSkeleton variant="models" />
            )}
          </LazySection>
        </Presence>

        <Presence show={showHomeStats}>
          <LazySection fallback={null}>
            <HomeNewsSection />
          </LazySection>
        </Presence>

        <Presence show={showHomeStats}>
          <LazySection fallback={null}>
            <HomeWantedSection />
          </LazySection>
        </Presence>

        <Presence show={showHomeStats}>
          <LazySection fallback={null}>
            <HomeAuctionsSection />
          </LazySection>
        </Presence>

        {/* Right column (desktop only, appears after a delay): news on top, the new-cars brand card below — either one alone takes the top slot. */}
        {sideWidgets && !recognizeErrorKey && sideVehicle?.brand && (
          <div className="pointer-events-none fixed top-20 right-4 z-10 flex max-h-[calc(100vh-6rem)] w-60 flex-col gap-3 overflow-x-hidden overflow-y-auto">
            <LoadErrorBoundary silent>
              <Suspense fallback={null}>
                <NewsWidget brand={sideVehicle.brand} model={sideVehicle.model} year={sideVehicle.year} />
              </Suspense>
            </LoadErrorBoundary>

            {community.rightFirst && (
              <LoadErrorBoundary silent>
                <Suspense fallback={null}>
                  <CommunityWidget icon="🔧" title={t('social.stackexchange')} side="right" {...community.rightFirst} />
                </Suspense>
              </LoadErrorBoundary>
            )}

            {community.stockNewsFirst && (
              <LoadErrorBoundary silent>
                <Suspense fallback={null}>
                  <StockNewsWidget news={community.stockNewsFirst} side="right" />
                </Suspense>
              </LoadErrorBoundary>
            )}

            <LoadErrorBoundary silent>
              <Suspense fallback={null}>
                <NewCarsWidget key={sideVehicle.brand} brand={sideVehicle.brand} />
              </Suspense>
            </LoadErrorBoundary>
          </div>
        )}

        {/* Second right column, beside the first (very wide screens, ~1s after it): mechanics Q&A. */}
        {(community.rightSecond || community.stockNewsSecond) && (
          <div className="pointer-events-none fixed top-20 right-67 z-10 flex max-h-[calc(100vh-6rem)] w-60 flex-col gap-3 overflow-x-hidden overflow-y-auto">
            {community.rightSecond && (
              <LoadErrorBoundary silent>
                <Suspense fallback={null}>
                  <CommunityWidget
                    icon="🔧"
                    title={t('social.stackexchange')}
                    side="right"
                    {...community.rightSecond}
                  />
                </Suspense>
              </LoadErrorBoundary>
            )}

            {community.stockNewsSecond && (
              <LoadErrorBoundary silent>
                <Suspense fallback={null}>
                  <StockNewsWidget news={community.stockNewsSecond} side="right" />
                </Suspense>
              </LoadErrorBoundary>
            )}
          </div>
        )}

        {/* Left column (desktop only, appears after a delay): Bluesky on top, share price below — either one alone takes the top slot. */}
        {sideWidgets && !recognizeErrorKey && sideVehicle?.brand && (
          <div className="pointer-events-none fixed top-20 left-4 z-10 flex max-h-[calc(100vh-6rem)] w-60 flex-col gap-3 overflow-x-hidden overflow-y-auto">
            {kind === 'plate' && (
              <LoadErrorBoundary silent>
                <Suspense fallback={null}>
                  <BlueskyWidget brand={sideVehicle.brand} model={sideVehicle.model} year={sideVehicle.year} />
                </Suspense>
              </LoadErrorBoundary>
            )}

            {community.leftFirst && (
              <LoadErrorBoundary silent>
                <Suspense fallback={null}>
                  <CommunityWidget icon="🐭" title={t('social.lemmy')} side="left" {...community.leftFirst} />
                </Suspense>
              </LoadErrorBoundary>
            )}

            <LoadErrorBoundary silent>
              <Suspense fallback={null}>
                <StockWidget brand={sideVehicle.brand} />
              </Suspense>
            </LoadErrorBoundary>
          </div>
        )}

        {/* Second left column, beside the first (very wide screens, ~1s after it): Lemmy. */}
        {community.leftSecond && (
          <div className="pointer-events-none fixed top-20 left-67 z-10 flex max-h-[calc(100vh-6rem)] w-60 flex-col gap-3 overflow-x-hidden overflow-y-auto">
            <LoadErrorBoundary silent>
              <Suspense fallback={null}>
                <CommunityWidget icon="🐭" title={t('social.lemmy')} side="left" {...community.leftSecond} />
              </Suspense>
            </LoadErrorBoundary>
          </div>
        )}
      </div>
    </div>
  )
}
