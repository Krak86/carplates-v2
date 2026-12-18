import { lazy } from 'react'
import type { ReactNode } from 'react'
import { CATALOG_INDEX_PATH, catalogMakePath, catalogParamsSchema, localizeRegistryRows } from '@carplates/shared'
import type { CatalogModel } from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import BrandLogo from '@/components/BrandLogo'
import BrandPronounceChip from '@/components/BrandPronounceChip'
import CatalogAdvancedSearchNote from '@/components/catalog/CatalogAdvancedSearchNote'
import CatalogAuctionLine from '@/components/catalog/CatalogAuctionLine'
import CatalogBaseLine from '@/components/catalog/CatalogBaseLine'
import CatalogBreadcrumb from '@/components/catalog/CatalogBreadcrumb'
import AuctionPricesBlock from '@/components/auction-prices/AuctionPricesBlock'
import LazySection from '@/components/LazySection'
import OwnershipBlock from '@/components/ownership/OwnershipBlock'
import TheftBlock from '@/components/theft/TheftBlock'
import { CompareTrayBar, CompareTrayButton } from '@/components/compare/CompareTray'
import CatalogSiblingChips from '@/components/catalog/CatalogSiblingChips'
import CatalogPhotoStrip from '@/components/catalog/CatalogPhotoStrip'
import CatalogViewChips from '@/components/catalog/CatalogViewChips'
import ModelVariants from '@/components/catalog/ModelVariants'
import TopStatBadges from '@/components/TopStatBadges'
import AskAssistantLink from '@/components/chat/AskAssistantLink'
import Card from '@/components/ui/Card'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { ApiError } from '@/lib/api'
import { toIntlLocale } from '@/lib/intl'
import { localizeRegion } from '@/lib/region-label'
import { catalogModelQuery } from '@/lib/queries'
import { specOf } from '@/lib/spec-identity'

import ExamplePlates from '@/routes/read/ExamplePlates'

import CatalogPageSkeleton from './CatalogPageSkeleton'
import CatalogStatsSection from './CatalogStatsSection'
import { typicalYear, yearRangeLabel } from './helpers'

// Own chunk: the section (and its query) starts only when it scrolls near the viewport.
const SimilarModels = lazy(() => import('@/components/catalog/SimilarModels'))

function CatalogNotFound(): ReactNode {
  const { t } = useTranslation()

  return (
    <Card>
      <h1 className="mb-2 text-xl font-semibold">{t('catalog.notFound')}</h1>
      <Link to="/" className="text-[var(--color-primary)] underline">
        {t('catalog.lookup')}
      </Link>
      <AskAssistantLink question={t('chat.ask.q.catalogModel')} className="mt-3" />
    </Card>
  )
}

function CatalogSummary({ model }: { model: CatalogModel }): ReactNode {
  const { t, i18n } = useTranslation()
  const name = `${model.makeName} ${model.modelName}`.trim()
  const years = yearRangeLabel(model)
  const topFuel = localizeRegistryRows('fuel', model.stats.fuel, i18n.language)[0]?.[0]
  const topRegion = model.stats.regions[0]?.[0]
  const count = model.n.toLocaleString(toIntlLocale(i18n.language))

  return (
    <p className="text-base">
      {t('catalog.summary', { name, count, years: years ? ` ${t('catalog.summaryYears', { years })}` : '' })}
      {topFuel ? ` ${t('catalog.summaryFuel', { fuel: topFuel })}` : ''}
      {topRegion ? ` ${t('catalog.summaryRegion', { region: localizeRegion(topRegion, i18n.language) })}` : ''}
    </p>
  )
}

// Lazy-loaded (see App.tsx). `/cars/:make/:model`: registry rollup of the model plus the card's model-level sections.
export default function CatalogModelRoute(): ReactNode {
  const { t } = useTranslation()
  const params = catalogParamsSchema.safeParse(useParams())
  const make = params.success ? params.data.make : ''
  const modelSlug = params.success ? params.data.model : ''
  const query = useQuery({ ...catalogModelQuery(make, modelSlug), enabled: params.success })
  const model = query.data
  useDocumentTitle(model ? `${model.makeName} ${model.modelName}`.trim() : undefined)

  if (!params.success || (query.error instanceof ApiError && query.error.status === 404)) return <CatalogNotFound />
  if (query.isError && !query.data) {
    return (
      <Card>
        <p className="text-base text-[var(--color-muted)]">{t('result.error')}</p>
      </Card>
    )
  }
  if (!model) return <CatalogPageSkeleton variant="model" />

  // Model-level data (photos, sections) of an upfitter page follow its base car; registry-keyed things keep the raw pair.
  const spec = specOf(model.topBrand, model.topModel)

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <CatalogBreadcrumb
        crumbs={[
          { label: t('catalog.crumbHome'), to: '/' },
          { label: t('catalog.crumbCars'), to: CATALOG_INDEX_PATH },
          { label: model.makeName, to: catalogMakePath(model.make) },
          { label: model.modelName }
        ]}
      />

      <CatalogPhotoStrip
        key={`${model.make}/${model.model}`}
        kind={model.kind}
        yearMin={model.yearMin}
        yearMax={model.yearMax}
        brand={spec.brand ?? model.topBrand}
        model={spec.model ?? model.topModel}
        label={`${model.makeName} ${model.modelName}`.trim()}
      />

      <Card>
        <div className="mb-2 flex items-center gap-3">
          {/* An upfitter page (СКС has no logo) shows its base car's logo. */}
          <BrandLogo brand={spec.brand ?? model.topBrand} size="sm" placeholder />
          <h1 className="text-xl font-semibold">
            {t('catalog.title', { name: `${model.makeName} ${model.modelName}`.trim() })}
          </h1>
          <BrandPronounceChip brand={model.topBrand} model={model.topModel} />
        </div>
        <CatalogBaseLine model={model} />
        <CatalogSummary model={model} />
        <CatalogAuctionLine makeName={model.makeName} />
        {typicalYear(model.stats.years) && (
          <p className="mt-2">
            <CompareTrayButton
              reference={{
                kind: 'model',
                make: model.make,
                model: model.model,
                year: typicalYear(model.stats.years) as number,
                fuel: null
              }}
              label={`${model.makeName} ${model.modelName}`.trim()}
            />
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TopStatBadges brand={model.topBrand} model={model.topModel} color={null} region={null} kind={model.kind} />
          <CatalogViewChips model={model} />
        </div>
        <div className="mt-2">
          <ExamplePlates brand={model.topBrand} model={model.topModel} />
        </div>
        <p className="mt-2 text-base">
          <Link to="/" className="text-[var(--color-primary)] underline">
            {t('catalog.lookup')}
          </Link>
        </p>
      </Card>

      <CatalogStatsSection model={model} />

      {/* No placeholder box: a model without enough tenures shows no card. */}
      <LazySection fallback={<></>}>
        <OwnershipBlock make={model.make} model={model.model} />
      </LazySection>

      <LazySection fallback={<></>}>
        <TheftBlock make={model.make} model={model.model} />
      </LazySection>

      <LazySection fallback={<></>}>
        <AuctionPricesBlock make={model.make} model={model.model} />
      </LazySection>

      <Card>
        <ModelVariants key={`${model.make}/${model.model}`} model={model} />
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-semibold">{t('catalog.otherModels')}</h2>
        <CatalogSiblingChips model={model} />
      </Card>

      {/* No placeholder box: the section renders nothing when the model has no neighbours (offline, not indexed). `gap-4` on the parent, not `space-y-4`: the LazySection wrapper is `display: contents`, so a margin-based gap would vanish around the card. */}
      <LazySection fallback={<></>}>
        <SimilarModels make={model.make} model={model.model} />
      </LazySection>

      <Card>
        <CatalogAdvancedSearchNote brand={model.topBrand} model={model.topModel} />
      </Card>
      <CompareTrayBar />
    </div>
  )
}
