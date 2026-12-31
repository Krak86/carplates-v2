import { Suspense, lazy } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes, useLocation } from 'react-router'

import Layout from '@/components/Layout'
import LoadErrorBoundary from '@/components/LoadErrorBoundary'
import RouteFallback from '@/components/RouteFallback'
import { lazyWithPacks } from '@/i18n/lazy-with-packs'
import { routeTitleKey, useDocumentTitle } from '@/hooks/useDocumentTitle'
import PageShareButton from '@/components/PageShareButton'
import { isCatalogPath, NO_SHARE_PATHS } from '@/components/use-page-share-actions'
import SearchRoute from '@/routes/SearchRoute'
import { useUiStore } from '@/store/ui-store'

const AboutRoute = lazyWithPacks(() => import('@/routes/AboutRoute'), 'about')
const LegalRoute = lazyWithPacks(() => import('@/routes/LegalRoute'), 'legal')
const ContactRoute = lazy(() => import('@/routes/ContactRoute'))
const AiRoute = lazyWithPacks(() => import('@/routes/ai/AiRoute'), 'ai')
const McpRoute = lazyWithPacks(() => import('@/routes/mcp/McpRoute'), 'mcp')
const InstallRoute = lazyWithPacks(() => import('@/routes/install/InstallRoute'), 'install')
const HistoryRoute = lazy(() => import('@/routes/history/HistoryRoute'))
const FavoritesRoute = lazy(() => import('@/routes/favorites/FavoritesRoute'))
const StatsRoute = lazyWithPacks(() => import('@/routes/stats/StatsRoute'), 'stats')
const WantedStatsRoute = lazy(() => import('@/routes/wanted/WantedStatsRoute'))
const AuctionsRoute = lazy(() => import('@/routes/auctions/AuctionsRoute'))
const FuelStatsRoute = lazy(() => import('@/routes/fuel/FuelStatsRoute'))
const SafetyStatsRoute = lazyWithPacks(() => import('@/routes/safety/SafetyStatsRoute'), 'safety')
const AlarmsRoute = lazyWithPacks(() => import('@/routes/alarms/AlarmsRoute'), 'alarms', 'roadSafety')
const RoadSafetyRoute = lazyWithPacks(() => import('@/routes/road-safety/RoadSafetyRoute'), 'roadSafety')
const NewsRoute = lazy(() => import('@/routes/news/NewsRoute'))
const DiscussRoute = lazyWithPacks(() => import('@/routes/DiscussRoute'), 'discuss')
const FunCardsRoute = lazyWithPacks(() => import('@/routes/fun-cards/FunCardsRoute'), 'funCards', 'read')
const RelaxRoute = lazyWithPacks(() => import('@/routes/RelaxRoute'), 'relax')
const ReleasesRoute = lazy(() => import('@/routes/releases/ReleasesRoute'))
const AlternativesRoute = lazyWithPacks(() => import('@/routes/alternatives/AlternativesRoute'), 'alternatives')
const ReadHubRoute = lazyWithPacks(() => import('@/routes/read/ReadHubRoute'), 'read')
const BodyTypesRoute = lazyWithPacks(() => import('@/routes/read/body-types/BodyTypesRoute'), 'read', 'size')
const SizesRoute = lazyWithPacks(() => import('@/routes/read/sizes/SizesRoute'), 'read', 'size')
const FleetRoute = lazyWithPacks(() => import('@/routes/read/fleet/FleetRoute'), 'read')
const PlatesRoute = lazyWithPacks(() => import('@/routes/read/plates/PlatesRoute'), 'read', 'vin')
const GenerationsRoute = lazyWithPacks(() => import('@/routes/read/generations/GenerationsRoute'), 'read', 'size')
const ElectricRoute = lazyWithPacks(() => import('@/routes/read/electric/ElectricRoute'), 'read')
const ImportsRoute = lazyWithPacks(() => import('@/routes/read/imports/ImportsRoute'), 'read')
const SafetyRoute = lazyWithPacks(() => import('@/routes/read/safety/SafetyRoute'), 'roadSafety', 'read', 'safety')
const FuelRoute = lazyWithPacks(() => import('@/routes/read/fuel/FuelRoute'), 'read')
const VinRoute = lazyWithPacks(() => import('@/routes/read/vin/VinRoute'), 'read', 'vin')
const ExtremesRoute = lazyWithPacks(() => import('@/routes/read/extremes/ExtremesRoute'), 'read', 'stats')
const RecallsRoute = lazyWithPacks(() => import('@/routes/read/recalls/RecallsRoute'), 'read')
const AuctionsGuideRoute = lazyWithPacks(() => import('@/routes/read/auctions/AuctionsGuideRoute'), 'read')
const DriverDocsRoute = lazyWithPacks(() => import('@/routes/read/driver-docs/DriverDocsRoute'), 'read')
const CatalogIndexRoute = lazy(() => import('@/routes/catalog/CatalogIndexRoute'))
const CatalogMakeRoute = lazy(() => import('@/routes/catalog/CatalogMakeRoute'))
const CatalogModelRoute = lazy(() => import('@/routes/catalog/CatalogModelRoute'))
const CompareRoute = lazyWithPacks(() => import('@/routes/compare/CompareRoute'), 'compare')
const GoRoute = lazy(() => import('@/routes/go/GoRoute'))
const SectionAliasRoute = lazy(() => import('@/routes/go/SectionAliasRoute'))
const StatsHubRoute = lazyWithPacks(() => import('@/routes/sitemap/StatsHubRoute'), 'sitemap')
const SitemapRoute = lazyWithPacks(() => import('@/routes/sitemap/SitemapRoute'), 'sitemap')
const CustomsRoute = lazy(() => import('@/routes/customs/CustomsRoute'))
const ShowroomRoute = lazy(() => import('@/routes/showroom/ShowroomRoute'))
const DataStatusRoute = lazy(() => import('@/routes/data-status/DataStatusRoute'))
const ShareRoute = lazy(() => import('@/routes/share/ShareRoute'))
const FeaturesRoute = lazy(() => import('@/routes/features/FeaturesRoute'))
const SettingsRoute = lazyWithPacks(() => import('@/routes/settings/SettingsRoute'), 'settings')
const EmailLinkRoute = lazy(() => import('@/routes/auth/EmailLinkRoute'))
const UnsubscribeRoute = lazy(() => import('@/routes/auth/UnsubscribeRoute'))
const LoginRoute = lazy(() => import('@/routes/auth/LoginRoute'))
const LogoutRoute = lazy(() => import('@/routes/auth/LogoutRoute'))
const ProfileRoute = lazyWithPacks(() => import('@/routes/profile/ProfileRoute'), 'profile')
const AdminRoute = lazyWithPacks(() => import('@/routes/admin/AdminRoute'), 'admin')
const AdvancedSearchRoute = lazy(() => import('@/routes/advanced-search/AdvancedSearchRoute'))
const RaceRoute = lazy(() => import('@/routes/RaceRoute'))
const PlayRoute = lazy(() => import('@/routes/play/PlayRoute'))

export default function App(): ReactNode {
  const { pathname } = useLocation()
  const { t } = useTranslation()
  const zen = useUiStore(s => s.zen)
  const titleKey = routeTitleKey(pathname)
  useDocumentTitle(titleKey ? t(titleKey) : undefined)
  // A plate / VIN result page is a single segment that is not a static route; the floating share button is hidden on mobile.
  const isCatalog = isCatalogPath(pathname)
  const isResultRoute = pathname !== '/' && pathname.split('/').filter(Boolean).length === 1 && !titleKey && !isCatalog
  const shareTitle = NO_SHARE_PATHS.has(pathname)
    ? undefined
    : titleKey
      ? t(titleKey)
      : isResultRoute
        ? decodeURIComponent(pathname.slice(1))
        : pathname === '/'
          ? t('app.title')
          : undefined
  // Catalog make / model pages have no static title key: the share sheet falls back to the page's own `document.title`.
  const showShare = !zen && (shareTitle !== undefined || isCatalog)

  return (
    <Layout>
      <LoadErrorBoundary resetKey={pathname}>
        {/* Viewport-tall: a bare spinner leaves QuickLinks inside the first screen, and it is pushed out
            (CLS 0.22 on /fuel) when the route chunk renders. */}
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<SearchRoute />} />
            <Route path="/about" element={<AboutRoute />} />
            <Route path="/install" element={<InstallRoute />} />
            <Route path="/ai" element={<AiRoute />} />
            <Route path="/mcp" element={<McpRoute />} />
            <Route path="/privacy" element={<LegalRoute doc="privacy" />} />
            <Route path="/terms" element={<LegalRoute doc="terms" />} />
            <Route path="/contact" element={<ContactRoute />} />
            <Route path="/history" element={<HistoryRoute />} />
            <Route path="/favorites" element={<FavoritesRoute />} />
            <Route path="/statistics" element={<StatsHubRoute />} />
            <Route path="/stats" element={<StatsRoute />} />
            <Route path="/wanted" element={<WantedStatsRoute />} />
            <Route path="/auctions" element={<AuctionsRoute />} />
            <Route path="/fuel" element={<FuelStatsRoute />} />
            <Route path="/safety" element={<SafetyStatsRoute />} />
            <Route path="/road-safety" element={<RoadSafetyRoute />} />
            <Route path="/alarms" element={<AlarmsRoute />} />
            <Route path="/news" element={<NewsRoute />} />
            <Route path="/discuss" element={<DiscussRoute />} />
            <Route path="/advanced-search" element={<AdvancedSearchRoute />} />
            <Route path="/play" element={<PlayRoute />} />
            <Route path="/race" element={<RaceRoute />} />
            <Route path="/fun-cards" element={<FunCardsRoute />} />
            <Route path="/relax" element={<RelaxRoute />} />
            <Route path="/releases" element={<ReleasesRoute />} />
            <Route path="/alternatives" element={<AlternativesRoute />} />
            <Route path="/read" element={<ReadHubRoute />} />
            <Route path="/read/body-types" element={<BodyTypesRoute />} />
            <Route path="/read/sizes" element={<SizesRoute />} />
            <Route path="/read/fleet" element={<FleetRoute />} />
            <Route path="/read/plates" element={<PlatesRoute />} />
            <Route path="/read/generations" element={<GenerationsRoute />} />
            <Route path="/read/electric" element={<ElectricRoute />} />
            <Route path="/read/imports" element={<ImportsRoute />} />
            <Route path="/read/safety" element={<SafetyRoute />} />
            <Route path="/read/fuel" element={<FuelRoute />} />
            <Route path="/read/vin" element={<VinRoute />} />
            <Route path="/read/extremes" element={<ExtremesRoute />} />
            <Route path="/read/recalls" element={<RecallsRoute />} />
            <Route path="/read/auctions" element={<AuctionsGuideRoute />} />
            <Route path="/read/driver-docs" element={<DriverDocsRoute />} />
            <Route path="/cars" element={<CatalogIndexRoute />} />
            <Route path="/cars/:make" element={<CatalogMakeRoute />} />
            <Route path="/cars/:make/:model" element={<CatalogModelRoute />} />
            <Route path="/compare" element={<CompareRoute />} />
            <Route path="/sitemap" element={<SitemapRoute />} />
            <Route path="/customs" element={<CustomsRoute />} />
            <Route path="/showroom" element={<ShowroomRoute />} />
            <Route path="/data-status" element={<DataStatusRoute />} />
            <Route path="/share" element={<ShareRoute />} />
            <Route path="/go/:alias" element={<GoRoute />} />
            <Route path="/s/:target/:section" element={<SectionAliasRoute />} />
            <Route path="/s/:section" element={<SectionAliasRoute />} />
            <Route path="/features" element={<FeaturesRoute />} />
            <Route path="/settings" element={<SettingsRoute />} />
            <Route path="/auth/email" element={<EmailLinkRoute />} />
            <Route path="/unsubscribe" element={<UnsubscribeRoute />} />
            <Route path="/login" element={<LoginRoute />} />
            <Route path="/logout" element={<LogoutRoute />} />
            <Route path="/profile" element={<ProfileRoute />} />
            <Route path="/admin" element={<AdminRoute />} />
            <Route path="/:query" element={<SearchRoute />} />
            <Route path="*" element={<SearchRoute />} />
          </Routes>
        </Suspense>
        {showShare && (
          <div className="mt-6 flex justify-center">
            <PageShareButton title={shareTitle} />
          </div>
        )}
      </LoadErrorBoundary>
    </Layout>
  )
}
