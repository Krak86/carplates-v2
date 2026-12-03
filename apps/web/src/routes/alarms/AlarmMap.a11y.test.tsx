import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

// Step 7: a selectable map is one Tab stop (roving tabindex); Home / End move inside it.
describe('AlarmMap keyboard', () => {
  it('has one tab stop and moves with Home / End', async () => {
    const two: FeatureCollection = {
      type: 'FeatureCollection' as const,
      features: [
        { type: 'Feature' as const, properties: { o: 'Київська' }, geometry: square },
        { type: 'Feature' as const, properties: { o: 'Львівська' }, geometry: square }
      ]
    }
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(alarmGeographyQuery('oblasts').queryKey, two)
    const onSelect = vi.fn()
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AlarmMap regions={regions} onSelectRegion={onSelect} />
      </QueryClientProvider>
    )
    const buttons = await screen.findAllByRole('button', { name: /./ })
    const shapes = buttons.filter(b => b.tagName.toLowerCase() === 'path')
    expect(shapes.filter(b => b.getAttribute('tabindex') === '0')).toHaveLength(1)
    shapes[0]!.focus()
    fireEvent.keyDown(shapes[0]!, { key: 'End' })
    expect(document.activeElement).toBe(shapes[1])
    expect(shapes[1]!.getAttribute('tabindex')).toBe('0')
    expect(shapes[0]!.getAttribute('tabindex')).toBe('-1')
    fireEvent.keyDown(shapes[1]!, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledTimes(1)
    await expectNoA11yViolations(container)
  })
})
