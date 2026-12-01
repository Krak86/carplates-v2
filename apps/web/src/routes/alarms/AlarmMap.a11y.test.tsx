import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, it, vi } from 'vitest'
import type { FeatureCollection, Polygon } from 'geojson'
import type { AlarmRegion } from '@carplates/shared'

import { i18nReady } from '@/i18n'
import { alarmGeographyQuery } from '@/lib/queries'
import AlarmMap from '@/routes/alarms/AlarmMap'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

const square: Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [30, 50],
      [31, 50],
      [31, 51],
      [30, 51],
      [30, 50]
    ]
  ]
}
const oblasts: FeatureCollection = {
  type: 'FeatureCollection' as const,
  features: [{ type: 'Feature' as const, properties: { o: 'Київська' }, geometry: square }]
}
const regions: AlarmRegion[] = [{ region: 'Київська область', scope: 'full', types: ['AIR'], areas: [] }]

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  )
})

// N3: a read-only map paints `<path aria-label>` shapes; `aria-label` is prohibited on a role-less element
// (axe `aria-prohibited-attr`), so each shape is an `img` when the map is not selectable.
describe('AlarmMap a11y', () => {
  it('labels read-only shapes with a role', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(alarmGeographyQuery('oblasts').queryKey, oblasts)
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AlarmMap regions={regions} />
      </QueryClientProvider>
    )
    await screen.findAllByRole('img')
    await expectNoA11yViolations(container)
  })
})
