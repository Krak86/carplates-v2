export type StatsHubItem = {
  /** Also the `sitemap.hub.item.<id>` text key. */
  id: string
  to: string
  icon: string
  /** `nav.*` key naming the page (core, so no pack needed). */
  titleKey: string
  /** Deep links into the page (`/stats` tabs): shown as small chips under the description. */
  tabs?: readonly { to: string; id: string }[]
}

export type StatsHubGroup = {
  id: string
  icon: string
  items: readonly StatsHubItem[]
}

/** `STATS_TABS` of `/stats`, as deep links (`?tab=`). */
const STATS_TAB_LINKS = (['overview', 'rankings', 'origin', 'ownership', 'registry'] as const).map(id => ({
  id,
  to: `/stats?tab=${id}`
}))

/** Every statistics page and the guides built on its numbers. A new statistics route is added here and to `SITEMAP_GROUPS`. */
export const STATS_HUB_GROUPS: readonly StatsHubGroup[] = [
  {
    id: 'fleet',
    icon: '📊',
    items: [
      { id: 'stats', to: '/stats', icon: '📊', titleKey: 'nav.stats', tabs: STATS_TAB_LINKS },
      { id: 'readFleet', to: '/read/fleet', icon: '🚘', titleKey: 'nav.readFleet' },
      { id: 'readImports', to: '/read/imports', icon: '🚢', titleKey: 'nav.readImports' },
      { id: 'readElectric', to: '/read/electric', icon: '🔋', titleKey: 'nav.readElectric' },
      { id: 'readExtremes', to: '/read/extremes', icon: '🏋️', titleKey: 'nav.readExtremes' },
      { id: 'cars', to: '/cars', icon: '🚗', titleKey: 'nav.cars' }
    ]
  },
  {
    id: 'fuelSafety',
    icon: '🛡️',
    items: [
      { id: 'fuel', to: '/fuel', icon: '🌿', titleKey: 'nav.fuel' },
      { id: 'readFuel', to: '/read/fuel', icon: '⛽', titleKey: 'nav.readFuel' },
      { id: 'safety', to: '/safety', icon: '🛡️', titleKey: 'nav.safety' },
      { id: 'readSafety', to: '/read/safety', icon: '💥', titleKey: 'nav.readSafety' },
      { id: 'roadSafety', to: '/road-safety', icon: '🛣️', titleKey: 'nav.roadSafety' }
    ]
  },
  {
    id: 'market',
    icon: '🔨',
    items: [
      { id: 'wanted', to: '/wanted', icon: '🚨', titleKey: 'nav.wanted' },
      { id: 'auctions', to: '/auctions', icon: '🔨', titleKey: 'nav.auctions' },
      { id: 'readAuctions', to: '/read/auctions', icon: '🌍', titleKey: 'nav.readAuctions' },
      { id: 'alarms', to: '/alarms', icon: '🚀', titleKey: 'nav.alarms' }
    ]
  },
  {
    id: 'data',
    icon: '🗂️',
    items: [{ id: 'dataStatus', to: '/data-status', icon: '🗂️', titleKey: 'nav.dataStatus' }]
  }
]

/** All page paths of the hub, for tests. */
export const STATS_HUB_PATHS: readonly string[] = STATS_HUB_GROUPS.flatMap(group => group.items.map(item => item.to))
