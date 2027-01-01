import { lazy, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  countOwners,
  fallbackVehicleColor,
  regionName,
  resolveVehicleColor,
  resolveVehicleKind,
  VEHICLE_COLOR_HEX
} from '@carplates/shared'
import type { VinDecodeResponse, VinFlagsField, VinPatternField } from '@carplates/shared'

import BrandLogo from '@/components/BrandLogo'
import BrandPronounceChip from '@/components/BrandPronounceChip'
import CatalogModelChip from '@/components/catalog/CatalogModelChip'
import CompareChip from '@/components/compare/CompareChip'
import CardTiltToggle from '@/components/CardTiltToggle'
import RaceGameButton from '@/components/game/RaceGameButton'
import CarWikiInfo from '@/components/CarWikiInfo'
import CopyAllInfoButton from '@/components/CopyAllInfoButton'
import FavoriteButton from '@/components/FavoriteButton'
import InfoPopover from '@/components/InfoPopover'
import InfoText from '@/components/InfoText'
import SafetyRatings from '@/components/SafetyRatings'
import { useCarHeroImageActions } from '@/components/use-car-hero-image-actions'
import Card from '@/components/ui/Card'
import { extractVehicleInfo } from '@/components/VinResult.helpers'
import VinBarcode from '@/components/vin/VinBarcode'
import VinRegistryHistory from '@/components/vin/VinRegistryHistory'
import VinDecodeTabs from '@/components/vin/VinDecodeTabs'
import VinTypicalData from '@/components/vin/VinTypicalData'
import LazySection from '@/components/LazySection'
import FunDocsChip from '@/components/FunDocsChip'
import OriginChip from '@/components/OriginChip'
import VinFlagsChip from '@/components/vin-flags/VinFlagsChip'
import UaAuctionChip from '@/components/ua-auctions/UaAuctionChip'
import FuelSplitChip from '@/components/FuelSplitChip'
import SteeringChip from '@/components/SteeringChip'
import UpfitterBaseChip from '@/components/UpfitterBaseChip'
import ModelNicknameChip from '@/components/ModelNicknameChip'
import { specOf } from '@/lib/spec-identity'
import { useCardMotion } from '@/hooks/useCardMotion'
import { ukraineFromActions } from '@/components/OriginSection.helpers'
import VinVehicleSummary from '@/components/vin/VinVehicleSummary'
import { countryIso, toFieldMap, typicalLookup } from '@/components/vin/helpers'
import { useVinFallback } from '@/components/vin/use-vin-fallback'
import { hasImportOperation } from '@/lib/auction-sites'
import { useUiStore } from '@/store/ui-store'

const AuctionCheck = lazy(() => import('@/components/AuctionCheck'))
const OriginSection = lazy(() => import('@/components/OriginSection'))
const WantedCheck = lazy(() => import('@/components/WantedCheck'))
const UaAuctionCheck = lazy(() => import('@/components/UaAuctionCheck'))

type Props = {
  data: VinDecodeResponse & VinFlagsField & VinPatternField
  /** Plate the visitor searched when this VIN was reached through another source (the registry has no row for it). */
  searchedPlate?: string | null
}

export default function VinResult({ data, searchedPlate = null }: Props): ReactNode {
  const { t } = useTranslation()
  const registry = data.registry
  const vehicle = extractVehicleInfo(data)
  const fields = toFieldMap(data.results)
  const fallback = useVinFallback(data, fields)
  const vehicleColor = resolveVehicleColor(registry?.actions[0]?.color) ?? fallbackVehicleColor(data.vin)
  const plate = registry?.plate ?? null
  const region = plate ? (regionName(plate) ?? null) : null
  // The origin chip opens the "Where it comes from" section (mounting it first if it is still lazy).
  const [originOpenSignal, setOriginOpenSignal] = useState(0)
  const [uaAuctionOpenSignal, setUaAuctionOpenSignal] = useState(0)
  // Wanted / auction lookups use the plate too (Garpun lists plates only, lots may name only the plate); the searched one wins.
  const sourcePlate = searchedPlate ?? plate
  const tiltEnabled = useUiStore(s => s.cardTiltEnabled)
  const glowRef = useCardMotion<HTMLDivElement>(tiltEnabled)
  // Model-level data keys on the base car of an upfitter conversion (Y69SKS VINs); the registry brand / model stay for display.
  const spec = specOf(vehicle.brand, vehicle.model)
  useCarHeroImageActions({ brand: spec.brand, model: spec.model, year: vehicle.year, key: data.vin })

  return (
    <div className="card-vt relative w-full max-w-content">
      {/* Wide viewports have room beside the card — float the toggle out there instead
          of stacking it above, which otherwise pushes the card down for no reason. */}
      <CardTiltToggle className="absolute top-0 -left-14 hidden lg:inline-flex" />
      <RaceGameButton
        color={VEHICLE_COLOR_HEX[vehicleColor]}
        kind={resolveVehicleKind(registry?.actions[0]?.kind)}
        bodyText={registry?.actions[0]?.body}
        plate={registry?.plate ?? ''}
        brand={vehicle.brand}
        vehicleLabel={[
          [vehicle.brand, vehicle.model].filter(Boolean).join(' '),
          vehicle.year ? `(${vehicle.year})` : '',
          registry?.plate
        ]
          .filter(Boolean)
          .join(' ')}
      />
      {/* On the VIN page only; behind a plate the "other sources" block above already names the vehicle. */}
      {!searchedPlate && (
        <div className="mb-3">
          <VinVehicleSummary fields={fields} fallback={fallback} />
        </div>
      )}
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
        <BrandLogo brand={vehicle.brand} variant="watermark" />
        <FavoriteButton kind="vin" value={data.vin} label={null} className="absolute top-3 right-3" />

        <div className="mb-1 flex items-center gap-1.5 pr-10 text-xl font-semibold lg:pr-8">
          <span aria-hidden>🆔</span>
          {t('vin.title')}
          <CopyAllInfoButton
            vehicle={vehicle}
            plate={plate}
            region={region}
            current={registry?.actions[0] ?? null}
            vin={data.vin}
            vinDecodeResults={data.results}
            vinRegistryActions={registry?.actions ?? null}
          />
          <BrandPronounceChip brand={vehicle.brand} model={vehicle.model} />
        </div>
        <VinBarcode vin={data.vin} />

        <div className="mb-3 flex flex-wrap items-center gap-1.5 empty:hidden">
          <OriginChip
            brand={vehicle.brand}
            model={vehicle.model}
            year={vehicle.year}
            vin={data.vin}
            plantCountry={countryIso(fields.get('Plant Country'))}
            plantCity={fields.get('Plant City')}
            onOpenSection={() => setOriginOpenSignal(n => n + 1)}
          />
          <SteeringChip steering={fields.get('Steering Location')} />
          <FuelSplitChip
            brand={vehicle.brand}
            model={vehicle.model}
            year={vehicle.year}
            fuel={registry?.actions[0]?.fuel}
            capacity={registry?.actions[0]?.capacity}
          />
          <CatalogModelChip brand={vehicle.brand} model={vehicle.model} />
          <UpfitterBaseChip brand={vehicle.brand} model={vehicle.model} />
          <ModelNicknameChip brand={vehicle.brand} model={vehicle.model} />
          <VinFlagsChip flags={data.vinFlags} />
          <UaAuctionChip plate={sourcePlate} vin={data.vin} onOpen={() => setUaAuctionOpenSignal(n => n + 1)} />
          <FunDocsChip vin={data.vin} />
          <CompareChip
            from={{ kind: 'vin', vin: data.vin }}
            label={[vehicle.brand, vehicle.model, vehicle.year, data.vin].filter(Boolean).join(' ')}
          />
        </div>

        {registry && (
          <div className="mb-4">
            <div className="flex justify-between gap-4 py-1.5 text-base">
              <span className="flex items-center gap-1.5 rounded bg-[var(--color-surface)]/20 px-1 py-0.5 text-[var(--color-muted)]">
                {t('field.ownersCount')}
                <InfoPopover
                  label={t('vin.info.about', { field: t('field.ownersCount') })}
                  title={t('field.ownersCount')}
                >
                  <InfoText text={t('field.about.ownersCount')} />
                </InfoPopover>
              </span>
              <span className="rounded bg-[var(--color-surface)]/20 px-1 py-0.5 text-right font-medium">
                {t('field.ownersCountValue', { count: countOwners(registry.actions) })}
              </span>
            </div>

            <VinRegistryHistory registry={registry} vin={data.vin} car={typicalLookup(fields, fallback)} />
          </div>
        )}

        <LazySection sections={['wanted']}>
          <WantedCheck plate={sourcePlate} vin={data.vin} />
        </LazySection>

        <LazySection sections={['ua-auctions']} forceMount={uaAuctionOpenSignal > 0}>
          <UaAuctionCheck plate={sourcePlate} vin={data.vin} openSignal={uaAuctionOpenSignal} />
        </LazySection>

        <div className="mt-4">
          <VinDecodeTabs
            data={data}
            overviewExtras={
              <>
                <SafetyRatings brand={spec.brand} model={spec.model} year={vehicle.year} body={vehicle.body} />
                <CarWikiInfo brand={spec.brand} model={spec.model} year={vehicle.year} />
                <VinTypicalData data={data} />
              </>
            }
          />
        </div>

        <LazySection sections={['origin']} forceMount={originOpenSignal > 0}>
          <OriginSection
            openSignal={originOpenSignal}
            brand={vehicle.brand}
            model={vehicle.model}
            year={vehicle.year}
            vin={data.vin}
            plantCountry={countryIso(fields.get('Plant Country'))}
            plantCity={fields.get('Plant City')}
            ukraine={ukraineFromActions(registry?.actions ?? [])}
          />
        </LazySection>

        <LazySection sections={['auctions']}>
          <AuctionCheck vin={data.vin} imported={hasImportOperation(registry?.actions ?? [])} />
        </LazySection>
      </Card>
    </div>
  )
}
