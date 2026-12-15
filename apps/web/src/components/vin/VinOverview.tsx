import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { VinDecodeResponse, VinPatternField } from '@carplates/shared'

import VinAssists from '@/components/vin/VinAssists'
import VinCarSchematic from '@/components/vin/VinCarSchematic'
import VinDetails from '@/components/vin/VinDetails'
import VinEngineCard from '@/components/vin/VinEngineCard'
import VinFallbackNote from '@/components/vin/VinFallbackNote'
import VinHeadline from '@/components/vin/VinHeadline'
import VinMotorcycleSchematic from '@/components/vin/VinMotorcycleSchematic'
import VinOriginCard from '@/components/vin/VinOriginCard'
import VinSegments from '@/components/vin/VinSegments'
import VinSection from '@/components/vin/VinSection'
import VinSmartphoneLinks from '@/components/vin/VinSmartphoneLinks'
import VinPatternCard from '@/components/vin/VinPatternCard'
import VinStatusBanner from '@/components/vin/VinStatusBanner'
import { useVinFallback } from '@/components/vin/use-vin-fallback'
import {
  buildSchematicModel,
  groupFields,
  hasAssists,
  hasCarSchematicData,
  hasEngineData,
  hasOriginData,
  toFieldMap,
  vehicleShape
} from '@/components/vin/helpers'

type Props = {
  data: VinDecodeResponse & VinPatternField
}

/** The default VIN view: anatomy, headline, car schematic, engine, origin, assists, then the grouped fields. */
export default function VinOverview({ data }: Props): ReactNode {
  const { t } = useTranslation()
  const fields = toFieldMap(data.results)
  const shape = vehicleShape(fields)
  const showCar = shape === 'car' && hasCarSchematicData(buildSchematicModel(fields))
  const fallback = useVinFallback(data, fields)

  return (
    <div>
      <VinStatusBanner fields={fields} />
      <VinSegments vin={data.vin} fields={fields} fallback={fallback} />
      <VinHeadline fields={fields} fallback={fallback} />
      <VinFallbackNote fields={fields} fallback={fallback} />

      {showCar && (
        <VinSection icon="🚗" title={t('vin.car.title')}>
          <VinCarSchematic fields={fields} />
        </VinSection>
      )}

      {shape === 'motorcycle' && (
        <VinSection icon="🏍️" title={t('vin.moto.title')}>
          <VinMotorcycleSchematic fields={fields} />
        </VinSection>
      )}

      {data.vinPattern && !hasEngineData(fields) && (
        <VinSection icon="🧬" title={t('vin.pattern.title')}>
          <VinPatternCard pattern={data.vinPattern} prefix={data.vin.slice(0, 8)} />
        </VinSection>
      )}

      {hasEngineData(fields) && (
        <VinSection icon="⚙️" title={t('vin.engine.title')}>
          <VinEngineCard fields={fields} registered={!!data.registry} />
        </VinSection>
      )}

      {hasOriginData(fields, fallback) && (
        <VinSection icon="🏭" title={t('vin.origin.title')}>
          <VinOriginCard fields={fields} fallback={fallback} />
        </VinSection>
      )}

      {hasAssists(fields) && (
        <VinSection icon="🛟" title={t('vin.assists.title')}>
          <VinAssists fields={fields} />

          <div className="mt-3">
            <VinSmartphoneLinks />
          </div>
        </VinSection>
      )}

      {groupFields(data.results).length > 0 && (
        <VinSection icon="📋" title={t('vin.details.title')}>
          <VinDetails results={data.results} />
        </VinSection>
      )}
    </div>
  )
}
