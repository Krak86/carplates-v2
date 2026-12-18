import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { VinDecodeResponse, VinFlagsField, VinPatternField } from '@carplates/shared'

import { i18nReady } from '@/i18n'
import VinResult from '@/components/VinResult'

await i18nReady

vi.mock(
  import('@/components/SafetyRatings'),
  () =>
    ({
      default: ({ brand, model }: { brand: string; model: string }) => (
        <span data-testid="spec">{`${brand}|${model}`}</span>
      )
    }) as never
)

function setup(brand: string, model: string) {
  const data = {
    vin: 'Y69SKS0000A000001',
    results: [],
    registry: {
      plate: 'KA8072HH',
      actions: [{ plate: 'KA8072HH', brand, model, makeYear: 2020, kind: 'ЛЕГКОВИЙ', body: 'ХЕТЧБЕК', color: 'БІЛИЙ' }]
    }
  } as unknown as VinDecodeResponse & VinFlagsField & VinPatternField
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <VinResult data={data} />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('VinResult', () => {
  it('shows the base car chip and feeds model-level sections with it for a Y69SKS VIN', () => {
    setup('СКС', 'HI30-ПС')
    expect(screen.getByText('based on HYUNDAI I30')).toBeInTheDocument()
    expect(screen.getByTestId('spec')).toHaveTextContent('HYUNDAI|I30')
  })

  it('keeps the raw pair for an ordinary car', () => {
    setup('BMW', 'X5')
    expect(screen.queryByText(/based on/)).toBeNull()
    expect(screen.getByTestId('spec')).toHaveTextContent('BMW|X5')
  })
})
