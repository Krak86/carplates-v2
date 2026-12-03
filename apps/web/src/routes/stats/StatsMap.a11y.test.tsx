import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Polygon } from 'geojson'

import type { UkraineGeography } from '@/lib/api'

import { i18nReady } from '@/i18n'
import { ukraineGeographyQuery } from '@/lib/queries'
import StatsMap from '@/routes/stats/StatsMap'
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
const geography = {
  type: 'FeatureCollection' as const,
  features: [{ type: 'Feature' as const, properties: { shapeISO: 'UA-30' }, geometry: square }]
} as unknown as UkraineGeography

describe('StatsMap a11y', () => {
  it('offers the values as a real table and has no axe violations', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(ukraineGeographyQuery().queryKey, geography)
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <StatsMap
          rows={[
            { label: 'Київ', value: 12 },
            { label: 'Львівська', value: 5 }
          ]}
        />
      </QueryClientProvider>
    )
    await screen.findAllByRole('img')
    expect(screen.getByRole('table', { hidden: true })).toBeTruthy()
    expect(screen.getAllByRole('rowheader', { hidden: true })).toHaveLength(2)
    await expectNoA11yViolations(container)
  })
})
