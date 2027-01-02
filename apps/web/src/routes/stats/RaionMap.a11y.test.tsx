import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { i18nReady } from '@/i18n'
import { alarmGeographyQuery, raionStatsQuery } from '@/lib/queries'
import RaionMap from '@/routes/stats/RaionMap'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

const square = (x: number) => ({
  type: 'Polygon' as const,
  coordinates: [
    [
      [x, 50],
      [x, 51],
      [x + 1, 51],
      [x + 1, 50],
      [x, 50]
    ]
  ]
})

const collection = (props: { o: string; n?: string }[]) => ({
  type: 'FeatureCollection' as const,
  features: props.map((properties, i) => ({ type: 'Feature' as const, properties, geometry: square(24 + i) }))
})

describe('RaionMap a11y', () => {
  it('has raion buttons, a data table and no axe violations, and opens a raion', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(
      alarmGeographyQuery('raions').queryKey,
      collection([
        { o: 'Львівська', n: 'Львівський' },
        { o: 'Львівська', n: 'Стрийський' }
      ])
    )
    queryClient.setQueryData(alarmGeographyQuery('oblasts').queryKey, collection([{ o: 'Львівська' }]))
    queryClient.setQueryData(raionStatsQuery().queryKey, {
      hazardYear: 2025,
      unresolved: 1,
      noCode: 2,
      raions: [
        {
          oblast: 'Львівська',
          raion: 'Львівський',
          fleet: 500,
          models: [{ value: 'VOLKSWAGEN GOLF', n: 50 }],
          fuels: [{ value: 'petrol', n: 300 }],
          hazards: 3,
          concentrations: 1,
          auctions: 4
        }
      ]
    })
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <RaionMap />
      </QueryClientProvider>
    )

    const buttons = await screen.findAllByRole('button', { name: /ий, / })
    expect(buttons).toHaveLength(2)
    expect(screen.getByRole('table', { hidden: true })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /^Львівський, / }))
    expect(screen.getByText('VOLKSWAGEN GOLF')).toBeTruthy()
    await expectNoA11yViolations(container)

    fireEvent.click(screen.getByRole('button', { name: /^Стрийський, / }))
    expect(screen.queryByText('VOLKSWAGEN GOLF')).toBeNull()

    const search = container.querySelector('input[type="search"]') as HTMLInputElement
    fireEvent.change(search, { target: { value: 'львівський' } })
    expect(screen.getByText('VOLKSWAGEN GOLF')).toBeTruthy()
  })
})
