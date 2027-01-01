import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import {
  dealerUrl,
  denormalizePlate,
  fallbackVehicleColor,
  isVin,
  normalizeBody,
  resolveVehicleColor,
  resolveVehicleKind,
  VEHICLE_COLOR_HEX
} from '@carplates/shared'
import type { Currency, PlateLookupResponse, VinFlagsField } from '@carplates/shared'

import BrandLogo from '@/components/BrandLogo'
import BrandPronounceChip from '@/components/BrandPronounceChip'
import CatalogModelLink from '@/components/catalog/CatalogModelLink'
import BrandSiteChip from '@/components/BrandSiteChip'
import PageShareButton from '@/components/PageShareButton'
import PlateCardButton from '@/components/PlateCardButton'
import NewCarsLink from '@/components/NewCarsLink'
import EstimatedValueChip from '@/components/EstimatedValueChip'
import FunDocsChip from '@/components/FunDocsChip'
import CardTiltToggle from '@/components/CardTiltToggle'
import RaceGameButton from '@/components/game/RaceGameButton'
import RaceTestDriveChip from '@/components/game/RaceTestDriveChip'
import ColorSwatch from '@/components/ColorSwatch'
import CopyAllInfoButton from '@/components/CopyAllInfoButton'
import CopyButton from '@/components/CopyButton'
import LastOperationChip from '@/components/LastOperationChip'
import ResultSummary from '@/components/ResultSummary'
import CollapsibleChips from '@/components/CollapsibleChips'
import LazySection from '@/components/LazySection'
import ReportIssueLink from '@/components/ReportIssueLink'
import RegionFlagInfo from '@/components/RegionFlagInfo'
import RegionLabel from '@/components/RegionLabel'
import FieldInfoButton from '@/components/FieldInfoButton'
import OwnerInfo from '@/components/OwnerInfo'
import PurposeInfo from '@/components/PurposeInfo'
import NoRegionBadge from '@/components/NoRegionBadge'
import RegistrationTimeline from '@/components/RegistrationTimeline'
import { CardJumpContext } from '@/components/card-jump'
import RowJump from '@/components/RowJump'
import {
  hasSpecGroup,
  kgToTonnes,
  SPEC_GROUPS,
  type JumpSection,
  type JumpTarget,
  type SpecGroup
} from '@/components/RdwSpecs.helpers'
import { useVehicleSize } from '@/components/size/use-vehicle-size'
import ElectricLink from '@/components/ElectricLink'
import { getBodyInfo, getFuelIcon } from '@/components/ResultCard.helpers'
import PaidFeatureSections from '@/components/paid/PaidFeatureSections'
import CompareChip from '@/components/compare/CompareChip'
import GenerationChip from '@/components/GenerationChip'
import SizeClassChip from '@/components/size/SizeClassChip'
import VdbChips from '@/components/VdbChips'
import FieldRow from '@/components/FieldRow'
import FuelSplitChip from '@/components/FuelSplitChip'
import OwnershipLine from '@/components/ownership/OwnershipLine'
import VinFlagsChip from '@/components/vin-flags/VinFlagsChip'
import PlateSegments from '@/components/PlateSegments'
import UaPlateBadge from '@/components/UaPlateBadge'
import SectionHeader from '@/components/SectionHeader'
import SectionCount from '@/components/SectionCount'
import SectionInfo from '@/components/SectionInfo'
import ShareButton from '@/components/ShareButton'
import RegionAlarmChip from '@/components/RegionAlarmChip'
import RegionCrashChip from '@/components/RegionCrashChip'
import SafetyStarsChip from '@/components/SafetyStarsChip'
import TopStatBadges from '@/components/TopStatBadges'
import { useCarHeroImageActions } from '@/components/use-car-hero-image-actions'
import UpfitterBaseChip from '@/components/UpfitterBaseChip'
import ModelNicknameChip from '@/components/ModelNicknameChip'
import { specOf } from '@/lib/spec-identity'
import { useChipsPending } from '@/components/use-chips-pending'
import { useCopyFeedback } from '@/components/use-copy-feedback'
import Card from '@/components/ui/Card'
import Model3dButton from '@/components/Model3dButton'
import PartsCatalogChip from '@/components/PartsCatalogChip'
import TuningChip from '@/components/TuningChip'
import Model360Button from '@/components/Model360Button'
import VerificationLinks from '@/components/VerificationLinks'
import UaAuctionChip from '@/components/ua-auctions/UaAuctionChip'
import TheftChip from '@/components/theft/TheftChip'
import WantedChip from '@/components/WantedChip'
import VinDecodeTabs from '@/components/vin/VinDecodeTabs'
import OriginChip from '@/components/OriginChip'
import DriverAssistSection from '@/components/DriverAssistSection'
import SteeringChip from '@/components/SteeringChip'
import { ukraineFromActions } from '@/components/OriginSection.helpers'
import { countryIso, groupFields, toFieldMap } from '@/components/vin/helpers'
import VinSince2021Note from '@/components/vin/VinSince2021Note'
import VinToggleSection from '@/components/vin/VinToggleSection'
import { useCardMotion } from '@/hooks/useCardMotion'
import { cn } from '@/lib/cn'
import { koatuuRegion } from '@/lib/koatuu'
import { useRegionLabel } from '@/lib/region-label'
import { depMapsUrl } from '@/lib/maps'
import { hasImportOperation } from '@/lib/auction-sites'
import { plateHistoryQuery, rdwQuery, vinQuery } from '@/lib/queries'
import { openCardSection } from '@/lib/card-sections'
import { scrollElementIntoView } from '@/lib/share-section'
import { formatVehicleLabel } from '@/lib/vehicle-label'
import { bodyGuideShape, FLEET_PATH, readHref } from '@/routes/read/links'
import ReadGuideLink from '@/components/ReadGuideLink'
import { useUiStore } from '@/store/ui-store'
import SectionSkeleton from '@/components/ui/SectionSkeleton'
import { lazyWithPacks } from '@/i18n/lazy-with-packs'

// Everything below the fold loads on demand (near the viewport, or a `?section=` share link): see LazySection.
const FavoriteButton = lazy(() => import('@/components/FavoriteButton'))
const VehicleKindIcon = lazy(() => import('@/components/VehicleKindIcon'))
const OriginSection = lazy(() => import('@/components/OriginSection'))
const TuningSection = lazy(() => import('@/components/TuningSection'))
const AuctionCheck = lazy(() => import('@/components/AuctionCheck'))
const WantedCheck = lazy(() => import('@/components/WantedCheck'))
const UaAuctionCheck = lazy(() => import('@/components/UaAuctionCheck'))
const StockSection = lazy(() => import('@/components/StockSection'))
const SharePriceSection = lazy(() => import('@/components/SharePriceSection'))
const SocialSection = lazy(() => import('@/components/SocialSection'))
const NewsSection = lazy(() => import('@/components/NewsSection'))
const NearbyServices = lazy(() => import('@/components/NearbyServices'))
const CarWikiInfo = lazy(() => import('@/components/CarWikiInfo'))
const VehiclePhotos = lazy(() => import('@/components/VehiclePhotos'))
const VideoReviews = lazy(() => import('@/components/VideoReviews'))
const ReviewLinks = lazy(() => import('@/components/ReviewLinks'))
const FuelEconomy = lazy(() => import('@/components/FuelEconomy'))
const FiMileage = lazy(() => import('@/components/FiMileage'))
const EstimatedValueSection = lazy(() => import('@/components/EstimatedValueSection'))
const UsBasePriceFromVin = lazy(() => import('@/components/UsBasePriceFromVin'))
const RdwSpecs = lazy(() => import('@/components/RdwSpecs'))
const RdwRecalls = lazy(() => import('@/components/RdwRecalls'))
const MotFaults = lazy(() => import('@/components/MotFaults'))
const OpenEv = lazy(() => import('@/components/OpenEv'))
const WikiSpecs = lazy(() => import('@/components/WikiSpecs'))
const SafetyRatings = lazyWithPacks(() => import('@/components/SafetyRatings'), 'safety')
const VehicleSizeSection = lazy(() => import('@/components/size/VehicleSizeSection'))

type Props = {
  data: PlateLookupResponse & VinFlagsField
}

export default function ResultCard({ data }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const regionLabel = useRegionLabel()
  const [searchParams] = useSearchParams()
  const isSharedHistory = searchParams.get('section') === 'history'
  const [showMore, setShowMore] = useState(() => isSharedHistory)
  const isSharedVin = searchParams.get('section') === 'vin'
  const [showVin, setShowVin] = useState(() => isSharedVin)
  const isSharedBasic = searchParams.get('section') === 'basic'
  const [showBasic, setShowBasic] = useState(true)
  // The header chip's chevron and the Estimated value section share the currency; each chevron click bumps the signal.
  const [valueCurrency, setValueCurrency] = useState<Currency>('EUR')
  const [valueOpenSignal, setValueOpenSignal] = useState(0)
  const [raceOpenSignal, setRaceOpenSignal] = useState(0)
  // The size-class chip's chevron opens the Size & parking section the same way.
  const [sizeOpenSignal, setSizeOpenSignal] = useState(0)
  // The "imported" status chip opens the Auction history section (mounting it first if it is still lazy).
  const [auctionOpenSignal, setAuctionOpenSignal] = useState(0)
  const [wantedOpenSignal, setWantedOpenSignal] = useState(0)
  const [uaAuctionOpenSignal, setUaAuctionOpenSignal] = useState(0)
  // The origin (flags) chip opens the "Where it comes from" section the same way.
  const [originOpenSignal, setOriginOpenSignal] = useState(0)
  const [ratingsOpenSignal, setRatingsOpenSignal] = useState(0)
  // Links inside the Specs block open the section that goes deeper.
  const [emissionsOpenSignal, setEmissionsOpenSignal] = useState(0)
  const [enginesOpenSignal, setEnginesOpenSignal] = useState(0)
  const [historyOpenSignal, setHistoryOpenSignal] = useState(0)
  const [vinOpenSignal, setVinOpenSignal] = useState(0)
  const [specsJump, setSpecsJump] = useState<{ signal: number; group: SpecGroup | null }>({ signal: 0, group: null })
  const basicRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<HTMLDivElement>(null)
  const vinRef = useRef<HTMLDivElement>(null)
  // Every cross-link on the card (Specs groups, the sections below, the basic rows' ↓ buttons) ends here.
  const jumpToSection = (target: JumpTarget): void => {
    const specsGroup = SPEC_GROUPS.find(g => target === `specs-${g}`)
    if (specsGroup) {
      setSpecsJump(prev => ({ signal: prev.signal + 1, group: specsGroup }))
      return
    }
    if (target === 'history' || target === 'vin') {
      // These sections are already mounted: open them (they own no scroll), then scroll to their header.
      const isHistory = target === 'history'
      if (isHistory) {
        setShowMore(true)
        setHistoryOpenSignal(n => n + 1)
      } else {
        setShowVin(true)
        setVinOpenSignal(n => n + 1)
      }
      const el = (isHistory ? historyRef : vinRef).current
      if (el) scrollElementIntoView(el)
      return
    }
    const bump: Record<JumpSection, typeof setSizeOpenSignal> = {
      size: setSizeOpenSignal,
      value: setValueOpenSignal,
      emissions: setEmissionsOpenSignal,
      engines: setEnginesOpenSignal
    }
    bump[target as JumpSection](n => n + 1)
  }
  const plateCopy = useCopyFeedback()
  const vinCopy = useCopyFeedback()
  const tiltEnabled = useUiStore(s => s.cardTiltEnabled)
  const glowRef = useCardMotion<HTMLDivElement>(tiltEnabled)
  const c = data.current
  // Model-level data (specs, photos, ratings, ...) keys on the base car of an upfitter conversion; registry-keyed things keep c.brand / c.model.
  const spec = specOf(c.brand, c.model)
  // The basic rows' ↓ buttons only show where the section they lead to has something to show for this car.
  const { data: rdwData } = useQuery({
    ...rdwQuery(spec.brand ?? '', spec.model ?? '', c.makeYear ?? 0, c.kind),
    enabled: !!(spec.brand && spec.model && c.makeYear)
  })
  const rdwSpecs = rdwData?.match?.specs
  const hasSpecs = (group: SpecGroup): boolean => !!rdwSpecs && hasSpecGroup(rdwSpecs, group, c.fuel)
  const size = useVehicleSize({ brand: spec.brand, model: spec.model, year: c.makeYear, kind: c.kind, body: c.body })
  const hasSize = !!size?.cls
  // The body row links to the guide's card for this shape, only when a source actually named the body style.
  const guideShape = size?.shapeKnown ? bodyGuideShape(size.shape) : null
  // Pre-1981 / Soviet vehicles carry a short chassis number in the VIN field: show it, but nothing can decode it.
  const isLegacyVin = c.vin != null && !isVin(c.vin)
  const hasVin = c.vin != null && !isLegacyVin
  const vehicleKind = resolveVehicleKind(c.kind)
  const bodyInfo = getBodyInfo(c.body)
  const vehicleColor = resolveVehicleColor(c.color) ?? fallbackVehicleColor(data.plate)
  const brandDealerUrl = dealerUrl(c.brand)
  const chipsPending = useChipsPending({ brand: spec.brand, model: spec.model, kind: c.kind })
  useCarHeroImageActions({ brand: spec.brand, model: spec.model, year: c.makeYear, key: c.vin || data.plate })

  // Plate history covers every vehicle that ever wore this plate, reassignment
  // included. A VIN's own registry rows cover every plate that vehicle ever
  // wore. Neither subsumes the other, so both run and render as separate sections.
  const plateHistory = useQuery({ ...plateHistoryQuery(data.plate), enabled: showMore })
  const vinDetail = useQuery({ ...vinQuery(c.vin ?? ''), enabled: (showMore || showVin) && hasVin })

  // A pure EV has no engine capacity — power_kwt (2026+ only) is its only engine
  // figure, so it takes the capacity row's place instead of being hidden.
  const hasCapacity = c.capacity != null
  const engineLabel = hasCapacity ? t('field.capacityName') : t('field.power')
  // Capacity reads best as "1591 cc (~1.6 L)" — the unit sits with the value, like the weight row.
  const engineValue = hasCapacity
    ? `${c.capacity} ${t('field.unitCc')} (~${(c.capacity! / 1000).toFixed(1)} ${t('field.unitL')})`
    : c.powerKwt

  // Rows the Basic section actually renders (empty ones are skipped; owner type and owners count always show).
  const basicCount =
    [
      c.body,
      engineValue,
      c.color,
      c.fuel,
      c.ownWeight,
      c.kind,
      c.purpose,
      hasCapacity && c.powerKwt,
      c.dReg,
      c.dep,
      c.regAddrKoatuu,
      c.vin
    ].filter(Boolean).length + 2
  const vinFields = vinDetail.data ? toFieldMap(vinDetail.data.results) : null
  const vinFieldCount = vinDetail.data
    ? groupFields(vinDetail.data.results).reduce((sum, g) => sum + g.rows.length, 0)
    : undefined
  const plateActions = plateHistory.data?.actions.length
  const vinActions = vinDetail.data?.registry?.actions.length
  const historyCount =
    plateActions != null && vinActions != null ? `${plateActions}/${vinActions}` : (plateActions ?? vinActions)

  useEffect(() => {
    if (isSharedHistory && historyRef.current) scrollElementIntoView(historyRef.current)
  }, [isSharedHistory])

  useEffect(() => {
    if (isSharedVin && vinRef.current) scrollElementIntoView(vinRef.current)
  }, [isSharedVin])

  useEffect(() => {
    if (isSharedBasic && basicRef.current) scrollElementIntoView(basicRef.current)
  }, [isSharedBasic])

  return (
    <div className="card-vt relative w-full max-w-content">
      {/* Wide viewports have room beside the card — float the toggle out there instead
          of stacking it above, which otherwise pushes the card down for no reason. */}
      <CardTiltToggle className="absolute top-0 -left-14 hidden lg:inline-flex" />
      <RaceGameButton
        openSignal={raceOpenSignal}
        color={VEHICLE_COLOR_HEX[vehicleColor]}
        kind={vehicleKind}
        bodyText={c.body}
        plate={data.plate}
        brand={c.brand}
        vehicleLabel={[[c.brand, c.model].filter(Boolean).join(' '), c.makeYear ? `(${c.makeYear})` : '', data.plate]
          .filter(Boolean)
          .join(' ')}
      />
      <CardJumpContext value={jumpToSection}>
        <Card
          ref={glowRef}
          className="group relative isolate w-full transform-[perspective(var(--tilt-perspective,1200px))_rotateX(var(--tilt-x,0deg))_rotateY(var(--tilt-y,0deg))] overflow-hidden shadow-2xl! transition-[transform,box-shadow] duration-200 ease-out will-change-transform backface-hidden hover:shadow-xl!"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-12 -z-20 animate-glow-breathe opacity-35 blur-3xl transition-[background] duration-300 ease-out"
            style={{
              background: `radial-gradient(ellipse at var(--glow-x, 0%) var(--glow-y, 0%), ${VEHICLE_COLOR_HEX[vehicleColor]}, transparent 70%)`
            }}
          />
          <BrandLogo brand={c.brand} variant="watermark" />
          <Suspense fallback={null}>
            <FavoriteButton
              kind="plate"
              value={data.plate}
              label={formatVehicleLabel({ brand: c.brand, model: c.model, year: c.makeYear, color: c.color })}
              className="absolute top-3 right-3"
            />
          </Suspense>

          <div className="mb-1 flex items-stretch gap-3 pr-12 lg:pr-8">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xl font-semibold">
                <BrandLogo brand={c.brand} />
                <span className="min-w-0 break-words">
                  <CatalogModelLink brand={c.brand} model={c.model}>
                    {[c.brand, c.model].filter(Boolean).join(' ')}
                  </CatalogModelLink>{' '}
                  {c.makeYear ? `(${c.makeYear})` : ''}
                </span>
                <BrandPronounceChip brand={c.brand} model={c.model} />
                <CopyAllInfoButton
                  className="shrink-0"
                  vehicle={{ brand: c.brand, model: c.model, year: c.makeYear, body: c.body }}
                  plate={data.plate}
                  region={regionLabel(data.region)}
                  current={c}
                  vin={c.vin}
                  vinDecodeResults={null}
                  vinRegistryActions={null}
                />
              </div>
              <div className="mb-1 flex flex-wrap gap-1.5 empty:hidden">
                <UpfitterBaseChip brand={c.brand} model={c.model} />
                <ModelNicknameChip brand={c.brand} model={c.model} />
              </div>
              <div className="flex flex-wrap items-center gap-y-1 text-base text-[var(--color-muted)]">
                <Link
                  viewTransition
                  to={`/${data.plate}`}
                  onClick={() => plateCopy.copy(data.plate)}
                  draggable={false}
                  className="align-middle select-text"
                >
                  <UaPlateBadge plate={data.plate} />
                </Link>
                <CopyButton
                  text={data.plate}
                  label={t('field.plate')}
                  feedback={plateCopy}
                  className="mx-1.5 align-middle"
                />
                {data.region && (
                  <>
                    <RegionLabel region={data.region}>{regionLabel(data.region)}</RegionLabel>
                    <span className="ml-1.5 inline-flex">
                      <RegionFlagInfo region={data.region} label={regionLabel(data.region)} />
                    </span>
                    <Link
                      to="/play?game=region"
                      title={t('play.quiz.region.title')}
                      aria-label={t('play.quiz.region.title')}
                      className="ml-1.5 align-middle no-underline"
                    >
                      <span aria-hidden>🎲</span>
                    </Link>
                  </>
                )}
                {!data.region && (
                  <span className="rounded bg-[var(--color-surface)]/20 px-1.5 py-0.5">
                    <NoRegionBadge plate={data.plate} />
                  </span>
                )}
                {c.plateInferred && (
                  <span
                    title={t('result.plateInferredHint')}
                    className="ml-2 rounded-full border border-[var(--color-border)] px-2 py-0.5 text-xs"
                  >
                    {t('result.plateInferred')}
                  </span>
                )}
              </div>
              {/* Reserves one chip-height up front so late-arriving chips never push the card down. */}
              <CollapsibleChips className="mt-1" pending={chipsPending}>
                {chipsPending && <span aria-hidden className="h-6 w-24 animate-pulse rounded-full bg-border" />}
                <WantedChip
                  plate={data.plate}
                  vin={hasVin ? c.vin : null}
                  onOpen={() => setWantedOpenSignal(n => n + 1)}
                />
                <UaAuctionChip
                  plate={data.plate}
                  vin={hasVin ? c.vin : null}
                  onOpen={() => setUaAuctionOpenSignal(n => n + 1)}
                />
                <LastOperationChip
                  operCode={c.operCode}
                  operName={c.operName}
                  dReg={c.dReg}
                  onOpenAuctions={hasVin ? () => setAuctionOpenSignal(n => n + 1) : undefined}
                  everImported={data.everImported}
                />
                <GenerationChip brand={spec.brand} model={spec.model} year={c.makeYear} />
                <OriginChip
                  brand={c.brand}
                  model={c.model}
                  year={c.makeYear}
                  vin={hasVin ? c.vin : null}
                  plantCountry={countryIso(vinFields?.get('Plant Country'))}
                  plantCity={vinFields?.get('Plant City')}
                  onOpenSection={() => setOriginOpenSignal(n => n + 1)}
                />
                <SteeringChip steering={vinFields?.get('Steering Location')} />
                <FuelSplitChip
                  brand={spec.brand}
                  model={spec.model}
                  year={c.makeYear}
                  fuel={c.fuel}
                  capacity={c.capacity}
                  onOpenSection={() => setEmissionsOpenSignal(n => n + 1)}
                />
                <SizeClassChip
                  brand={spec.brand}
                  model={spec.model}
                  year={c.makeYear}
                  kind={c.kind}
                  body={c.body}
                  onOpenSection={() => setSizeOpenSignal(n => n + 1)}
                />
                <TopStatBadges brand={c.brand} model={c.model} color={c.color} region={data.region} kind={c.kind} />
                <SafetyStarsChip
                  brand={spec.brand}
                  model={spec.model}
                  year={c.makeYear}
                  body={c.body}
                  onOpenSection={() => setRatingsOpenSignal(n => n + 1)}
                />
                <TheftChip brand={c.brand} model={c.model} />
                <VinFlagsChip flags={data.vinFlags} />
                <RegionAlarmChip region={data.region} />
                <RegionCrashChip region={data.region} />
                <VdbChips brand={spec.brand} model={spec.model} kind={c.kind} />
                {(data.plate || hasVin) && (
                  <CompareChip
                    from={data.plate ? { kind: 'plate', plate: data.plate } : { kind: 'vin', vin: c.vin ?? '' }}
                    label={[c.brand, c.model, c.makeYear, data.plate ? denormalizePlate(data.plate) : c.vin]
                      .filter(Boolean)
                      .join(' ')}
                  />
                )}
                <Model3dButton brand={spec.brand} model={spec.model} />
                <Model360Button brand={spec.brand} model={spec.model} />
                <TuningChip brand={spec.brand} model={spec.model} year={c.makeYear} body={c.body} />
                <PartsCatalogChip vin={hasVin ? c.vin : null} brand={c.brand} />
                <FunDocsChip plate={data.plate} vin={hasVin ? c.vin : null} />
                <RaceTestDriveChip onOpen={() => setRaceOpenSignal(n => n + 1)} />
                {data.plate && (
                  <PlateCardButton
                    plate={data.plate}
                    brand={c.brand}
                    model={c.model}
                    year={c.makeYear}
                    region={data.region}
                    regionLabel={data.region ? regionLabel(data.region) : null}
                    color={c.color}
                    kind={c.kind}
                  />
                )}
              </CollapsibleChips>
              <div className="mt-2 flex flex-wrap items-center gap-2 empty:hidden">
                <NewCarsLink brand={spec.brand} />
                {brandDealerUrl && <BrandSiteChip url={brandDealerUrl} />}
                <PageShareButton title={data.plate ?? c.vin} />
              </div>
            </div>
            <Suspense fallback={<div aria-hidden className="aspect-square max-h-20 shrink-0 max-md:hidden" />}>
              <VehicleKindIcon
                kind={vehicleKind}
                color={vehicleColor}
                className="aspect-square max-h-20 shrink-0 max-md:hidden"
                title={[c.kind && `${t('field.kind')}: ${c.kind}`, c.color && `${t('field.color')}: ${c.color}`]
                  .filter(Boolean)
                  .join('\n')}
              />
            </Suspense>
          </div>

          <ResultSummary
            plate={data.plate}
            vin={hasVin ? c.vin : null}
            brand={c.brand}
            model={c.model}
            year={c.makeYear}
            kind={c.kind}
            fuel={c.fuel}
            capacity={c.capacity}
            body={c.body}
            operCode={c.operCode}
            dReg={c.dReg}
            onOpen={(target): void => (target === 'history' ? jumpToSection('history') : openCardSection(target))}
          />

          <EstimatedValueChip
            brand={spec.brand}
            model={spec.model}
            year={c.makeYear}
            kind={c.kind}
            fuel={c.fuel}
            capacity={c.capacity}
            currency={valueCurrency}
            onOpenSection={() => setValueOpenSignal(n => n + 1)}
          />

          <PlateSegments plate={data.plate} region={data.region} />

          <div ref={basicRef} className="mt-3 border-t border-[var(--color-border)] pt-3">
            <SectionHeader
              icon="📋"
              title={
                <>
                  {t('result.basicLabel')} <SectionCount count={basicCount} />
                </>
              }
              info={<SectionInfo section="basic" title={t('result.basicLabel')} />}
              actions={<ShareButton section="basic" label={t('share.button', { section: t('result.basicLabel') })} />}
              open={showBasic}
              onToggle={() => setShowBasic(v => !v)}
              showLabel={t('result.basicShow')}
              hideLabel={t('result.basicHide')}
            />
          </div>

          <div
            aria-hidden={!showBasic}
            inert={!showBasic}
            data-thread={showBasic || undefined}
            className={cn(
              'grid transition-[grid-template-rows] duration-300 ease-in-out',
              showBasic ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
            )}
          >
            <div className="overflow-hidden">
              <div className="divide-y divide-[var(--color-border)]">
                <FieldRow
                  label={t('field.body')}
                  info="body"
                  value={
                    c.body && (
                      <span className="flex flex-col items-end">
                        <span className="inline-flex items-center gap-1.5">
                          {bodyInfo && (
                            <span aria-hidden title={t(bodyInfo.descriptionKey)}>
                              {bodyInfo.icon}
                            </span>
                          )}
                          {normalizeBody(c.body)}
                          <FieldInfoButton dimension="body" current={c.body} />
                          {guideShape && (
                            <Link
                              to={readHref.bodyTypes(guideShape)}
                              viewTransition
                              title={t('read.card.bodyLink', { shape: t(`size.shape.${guideShape}`) })}
                              aria-label={t('read.card.bodyLink', { shape: t(`size.shape.${guideShape}`) })}
                              className="inline-flex size-6 items-center justify-center rounded-full hover:bg-(--color-bg)"
                            >
                              <span aria-hidden>📖</span>
                            </Link>
                          )}
                          {hasSpecs('body') && <RowJump target="specs-body" />}
                        </span>
                        {bodyInfo && (
                          <span className="text-right text-xs text-muted">{t(bodyInfo.descriptionKey)}</span>
                        )}
                      </span>
                    )
                  }
                />
                <FieldRow
                  label={engineLabel}
                  value={
                    engineValue != null && engineValue !== '' && hasSpecs('engine') ? (
                      <span className="inline-flex items-center gap-1.5">
                        {engineValue}
                        <RowJump target="specs-engine" />
                      </span>
                    ) : (
                      engineValue
                    )
                  }
                  info={hasCapacity ? 'capacity' : 'power'}
                />
                <FieldRow
                  label={t('field.color')}
                  info="color"
                  value={
                    c.color && (
                      <span className="inline-flex items-center gap-1.5">
                        <ColorSwatch value={c.color} />
                        {c.color}
                        <FieldInfoButton dimension="color" current={c.color} />
                        <Link
                          to={`/stats?${new URLSearchParams({ dim: 'color', highlight: c.color })}`}
                          title={t('nav.stats')}
                          aria-label={t('nav.stats')}
                          className="rounded px-1 hover:bg-border/60"
                        >
                          <span aria-hidden>→</span>
                        </Link>
                      </span>
                    )
                  }
                />
                <FieldRow
                  label={t('field.fuel')}
                  info="fuel"
                  value={
                    c.fuel && (
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden>{getFuelIcon(c.fuel)}</span>
                        {c.fuel}
                        <FieldInfoButton dimension="fuel" current={c.fuel} />
                        <ElectricLink brand={spec.brand} model={spec.model} fuel={c.fuel} />
                        {hasSpecs('fleet') && <RowJump target="specs-fleet" />}
                      </span>
                    )
                  }
                />
                <FieldRow
                  label={t('field.weight')}
                  value={
                    c.ownWeight && (
                      <span className="inline-flex items-center gap-1.5">
                        {`${c.ownWeight} / ${c.totalWeight ?? '-'} ${t('field.unitKg')} (~${kgToTonnes(c.ownWeight)}${c.totalWeight ? ` / ${kgToTonnes(c.totalWeight)}` : ''} ${t('field.unitT')})`}
                        {hasSpecs('mass') && <RowJump target="specs-mass" />}
                      </span>
                    )
                  }
                  info="weight"
                />
                <FieldRow
                  label={t('field.kind')}
                  info="kind"
                  value={
                    c.kind && (
                      <span className="inline-flex items-center gap-1.5">
                        {c.kind}
                        <FieldInfoButton dimension="kind" current={c.kind} />
                        {hasSize && <RowJump target="size" />}
                      </span>
                    )
                  }
                />
                <FieldRow
                  label={t('field.purpose')}
                  value={c.purpose}
                  info="purpose"
                  infoExtra={<PurposeInfo current={c.purpose} />}
                />
                {hasCapacity && <FieldRow label={t('field.power')} value={c.powerKwt} info="power" />}
                <FieldRow
                  label={t('field.owner')}
                  info="owner"
                  infoExtra={<OwnerInfo person={c.person} />}
                  value={c.person === 'P' ? t('field.ownerPrivate') : t('field.ownerCompany')}
                />
                <div>
                  <FieldRow
                    label={t('field.ownersCount')}
                    info="ownersCount"
                    value={t('field.ownersCountValue', { count: data.ownersCount })}
                  />
                  <OwnershipLine brand={c.brand} model={c.model} />
                </div>
                <FieldRow
                  label={t('field.regDate')}
                  info="regDate"
                  value={
                    c.dReg && (
                      <span className="inline-flex items-center gap-1.5">
                        {c.dReg}
                        <RowJump target="history" />
                      </span>
                    )
                  }
                />
                <FieldRow
                  label={t('field.dep')}
                  info="dep"
                  value={
                    c.dep ? (
                      <a
                        href={depMapsUrl(c.dep)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--color-primary)]"
                      >
                        <span className="underline">{c.dep}</span>
                        <span aria-hidden className="no-underline">
                          ↗
                        </span>
                        <span className="sr-only">{t('field.opensNewTab')}</span>
                      </a>
                    ) : null
                  }
                />
                <FieldRow
                  label={t('field.koatuu')}
                  value={
                    c.regAddrKoatuu &&
                    [c.regAddrKoatuu, koatuuRegion(c.regAddrKoatuu, i18n.language)].filter(Boolean).join(' · ')
                  }
                  info="koatuu"
                />
                <FieldRow
                  label={t('field.vin')}
                  info="vin"
                  value={
                    isLegacyVin ? (
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <span>{c.vin}</span>

                        <span
                          title={t('result.vinLegacyHint')}
                          className="rounded-full border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-muted)]"
                        >
                          {t('result.vinLegacy')}
                        </span>

                        <CopyButton text={c.vin ?? ''} label={t('field.vin')} feedback={vinCopy} />
                      </span>
                    ) : c.vin ? (
                      <span className="inline-flex flex-wrap items-center justify-end gap-1">
                        <Link
                          viewTransition
                          to={`/${c.vin}`}
                          onClick={() => vinCopy.copy(c.vin ?? '')}
                          className="inline-flex items-center gap-1 text-[var(--color-primary)]"
                        >
                          <span className="[overflow-wrap:anywhere] underline">{c.vin}</span>
                          <span aria-hidden className="no-underline">
                            ›
                          </span>
                        </Link>
                        <CopyButton text={c.vin} label={t('field.vin')} feedback={vinCopy} />
                        <RowJump target="vin" />
                      </span>
                    ) : null
                  }
                />
              </div>

              <ReadGuideLink guide={FLEET_PATH} />
            </div>
          </div>

          {hasVin && (
            <VinToggleSection
              ref={vinRef}
              icon="🆔"
              defaultOpen={isSharedVin}
              openSignal={vinOpenSignal}
              onOpenChange={setShowVin}
              showLabel={t('vin.show')}
              hideLabel={t('vin.hide')}
              title={
                <>
                  {t('vin.title')} <SectionCount count={vinFieldCount} />
                </>
              }
              info={<SectionInfo section="vin" title={t('vin.title')} />}
              actions={<ShareButton section="vin" label={t('share.button', { section: t('vin.title') })} />}
            >
              {vinDetail.isPending && <SectionSkeleton />}
              {vinDetail.isError && <p className="text-base text-[var(--color-muted)]">{t('result.error')}</p>}
              {vinDetail.isSuccess && <VinDecodeTabs data={vinDetail.data} withBarcode />}
            </VinToggleSection>
          )}

          <VinToggleSection
            ref={historyRef}
            icon="⚙️"
            defaultOpen={isSharedHistory}
            openSignal={historyOpenSignal}
            onOpenChange={setShowMore}
            showLabel={t('result.historyShow')}
            hideLabel={t('result.historyHide')}
            title={
              <>
                {t('result.historyLabel')} <SectionCount count={historyCount} />
              </>
            }
            info={<SectionInfo section="history" title={t('result.historyLabel')} />}
            actions={<ShareButton section="history" label={t('share.button', { section: t('result.historyLabel') })} />}
          >
            <div className="mb-2">
              <FieldRow
                label={t('field.ownersCount')}
                info="ownersCount"
                value={t('field.ownersCountValue', { count: data.ownersCount })}
              />
            </div>

            <div className="mb-1 flex items-center gap-1.5 text-base font-semibold">
              <span aria-hidden>🕘</span>
              {t('result.historyTitle')}
            </div>
            {plateHistory.isPending && <SectionSkeleton />}
            {plateHistory.isError && <p className="text-base text-[var(--color-muted)]">{t('result.error')}</p>}
            {plateHistory.data && (
              <RegistrationTimeline
                actions={plateHistory.data.actions}
                currentPlate={data.plate}
                auctionKeys={{ plate: data.plate, vin: hasVin ? c.vin : null }}
                recallCar={{ brand: spec.brand, model: spec.model, year: c.makeYear }}
              />
            )}

            {hasVin && (vinDetail.isPending || vinDetail.isError || vinDetail.data?.registry) && (
              <div className="mt-4 border-t border-[var(--color-border)] pt-3">
                <div className="mb-1 flex items-center gap-1.5 text-base font-semibold">
                  <span aria-hidden>🆔</span>
                  {t('result.historyTitleVin')}
                </div>
                {vinDetail.isPending && <SectionSkeleton />}
                {vinDetail.isError && <p className="text-base text-[var(--color-muted)]">{t('result.error')}</p>}
                {vinDetail.data?.registry && (
                  <RegistrationTimeline actions={vinDetail.data.registry.actions} currentPlate={data.plate} />
                )}
                {vinDetail.data?.registry && <VinSince2021Note />}
              </div>
            )}

            {!c.vin && plateHistory.data && <VinSince2021Note variant="noVin" />}
          </VinToggleSection>

          {(data.plate || hasVin) && (
            <LazySection sections={['wanted']} forceMount={wantedOpenSignal > 0}>
              <WantedCheck plate={data.plate} vin={hasVin ? c.vin : null} openSignal={wantedOpenSignal} />
            </LazySection>
          )}

          {(data.plate || hasVin) && (
            <LazySection sections={['ua-auctions']} forceMount={uaAuctionOpenSignal > 0}>
              <UaAuctionCheck plate={data.plate} vin={hasVin ? c.vin : null} openSignal={uaAuctionOpenSignal} />
            </LazySection>
          )}

          <LazySection sections={['specs']} forceMount={specsJump.signal > 0}>
            <RdwSpecs
              brand={spec.brand}
              model={spec.model}
              year={c.makeYear}
              kind={c.kind}
              fuel={c.fuel}
              own={{ powerKw: c.powerKwt, displacementCc: c.capacity, massKg: c.ownWeight, grossMassKg: c.totalWeight }}
              onJump={jumpToSection}
              openSignal={specsJump.signal}
              openGroup={specsJump.group}
            />
          </LazySection>
          <LazySection sections={['engines']} forceMount={enginesOpenSignal > 0}>
            <WikiSpecs
              brand={spec.brand}
              model={spec.model}
              year={c.makeYear}
              kind={c.kind}
              own={{ fuel: c.fuel, displacementCc: c.capacity, powerKw: c.powerKwt, massKg: c.ownWeight }}
              openSignal={enginesOpenSignal}
            />
          </LazySection>
          <LazySection sections={['size']} forceMount={sizeOpenSignal > 0}>
            <VehicleSizeSection
              brand={spec.brand}
              model={spec.model}
              year={c.makeYear}
              kind={c.kind}
              body={c.body}
              vin={hasVin ? c.vin : null}
              openSignal={sizeOpenSignal}
              compareFrom={
                data.plate ? { kind: 'plate', plate: data.plate } : hasVin ? { kind: 'vin', vin: c.vin ?? '' } : null
              }
            />
          </LazySection>
          <LazySection sections={['assists']}>
            <DriverAssistSection fields={vinFields} euYear={rdwSpecs ? c.makeYear : null} />
          </LazySection>
          <LazySection sections={['value']} forceMount={valueOpenSignal > 0}>
            <EstimatedValueSection
              brand={spec.brand}
              model={spec.model}
              year={c.makeYear}
              kind={c.kind}
              fuel={c.fuel}
              capacity={c.capacity}
              vin={hasVin ? c.vin : null}
              currency={valueCurrency}
              onCurrencyChange={setValueCurrency}
              openSignal={valueOpenSignal}
            />
          </LazySection>
          {hasVin && (
            <LazySection sections={['value']} forceMount={valueOpenSignal > 0}>
              <UsBasePriceFromVin
                scope="noEu"
                vin={c.vin!}
                brand={spec.brand}
                model={spec.model}
                year={c.makeYear}
                kind={c.kind}
                fuel={c.fuel}
                capacity={c.capacity}
                currency={valueCurrency}
                onCurrencyChange={setValueCurrency}
              />
            </LazySection>
          )}
          <LazySection sections={['recalls']}>
            <RdwRecalls brand={spec.brand} model={spec.model} year={c.makeYear} kind={c.kind} />
          </LazySection>
          <LazySection sections={['faults']}>
            <MotFaults brand={spec.brand} model={spec.model} year={c.makeYear} kind={c.kind} fuel={c.fuel} />
          </LazySection>
          <LazySection sections={['electric']}>
            <OpenEv brand={spec.brand} model={spec.model} year={c.makeYear} fuel={c.fuel} />
          </LazySection>
          <LazySection sections={['emissions']} forceMount={emissionsOpenSignal > 0}>
            <FuelEconomy
              brand={spec.brand}
              model={spec.model}
              year={c.makeYear}
              fuel={c.fuel}
              capacity={c.capacity}
              kind={c.kind}
              openSignal={emissionsOpenSignal}
            />
          </LazySection>
          <LazySection>
            <FiMileage brand={spec.brand} model={spec.model} year={c.makeYear} fuel={c.fuel} kind={c.kind} />
          </LazySection>
          <LazySection sections={['ratings']} forceMount={ratingsOpenSignal > 0}>
            <SafetyRatings
              brand={spec.brand}
              model={spec.model}
              year={c.makeYear}
              body={c.body}
              openSignal={ratingsOpenSignal}
            />
          </LazySection>
          <LazySection sections={['reviews']}>
            <ReviewLinks brand={spec.brand} model={spec.model} year={c.makeYear} />
          </LazySection>
          <LazySection sections={['videos']}>
            <VideoReviews brand={spec.brand} model={spec.model} year={c.makeYear} />
          </LazySection>
          <LazySection sections={['wiki']}>
            <CarWikiInfo brand={spec.brand} model={spec.model} year={c.makeYear} />
          </LazySection>
          <LazySection sections={['nearby']}>
            <NearbyServices brand={spec.brand} />
          </LazySection>
          <LazySection>
            <TuningSection brand={spec.brand} model={spec.model} year={c.makeYear} body={c.body} />
          </LazySection>
          <LazySection sections={['photos']}>
            <VehiclePhotos brand={spec.brand} model={spec.model} year={c.makeYear} />
          </LazySection>
          <LazySection sections={['news']}>
            <NewsSection brand={spec.brand} model={spec.model} year={c.makeYear} />
          </LazySection>
          <LazySection sections={['social']}>
            <SocialSection brand={spec.brand} model={spec.model} year={c.makeYear} />
          </LazySection>
          <LazySection sections={['stock']}>
            <StockSection brand={spec.brand} model={spec.model} year={c.makeYear} kind={c.kind} />
          </LazySection>
          <LazySection sections={['shares']}>
            <SharePriceSection brand={spec.brand} />
          </LazySection>
          {c.brand && (
            <LazySection sections={['origin']} forceMount={originOpenSignal > 0}>
              <OriginSection
                openSignal={originOpenSignal}
                brand={c.brand}
                model={c.model}
                year={c.makeYear}
                vin={hasVin ? c.vin : null}
                plantCountry={countryIso(vinFields?.get('Plant Country'))}
                plantCity={vinFields?.get('Plant City')}
                ukraine={ukraineFromActions(
                  vinDetail.data?.registry?.actions ?? plateHistory.data?.actions ?? [],
                  !!data.everImported
                )}
              />
            </LazySection>
          )}
          {hasVin && c.vin && (
            <LazySection sections={['auctions']} forceMount={auctionOpenSignal > 0}>
              <AuctionCheck
                vin={c.vin}
                openSignal={auctionOpenSignal}
                imported={
                  !!data.everImported ||
                  hasImportOperation([
                    { operCode: c.operCode, operName: c.operName },
                    ...(vinDetail.data?.registry?.actions ?? plateHistory.data?.actions ?? [])
                  ])
                }
              />
            </LazySection>
          )}
          <PaidFeatureSections hasPlate={!!data.plate} hasVin={hasVin} />

          <VerificationLinks />

          <ReportIssueLink about={data.plate ?? c.vin ?? undefined} className="mt-4" />
        </Card>
      </CardJumpContext>
    </div>
  )
}
