import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, it } from 'vitest'
import type { PlateLookupResponse } from '@carplates/shared'

import { i18nReady } from '@/i18n'
import ResultCard from '@/components/ResultCard'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

const data: PlateLookupResponse = {
  plate: 'ВЕ7116АА',
  region: 'Миколаївська область',
  historyCount: 2,
  ownersCount: 1,
  current: {
    plate: 'ВЕ7116АА',
    person: 'P',
    regAddrKoatuu: '4823355100',
    operCode: 100,
    operName: 'ПЕРВИННА РЕЄСТРАЦIЯ',
    dReg: '2018-05-11',
    depCode: '1234',
    dep: 'ТСЦ 1234',
    brand: 'TOYOTA',
    model: 'CAMRY',
    vin: '4T1BF1FK5CU000001',
    makeYear: 2018,
    color: 'ЧОРНИЙ',
    kind: 'ЛЕГКОВИЙ',
    body: 'СЕДАН',
    purpose: 'ЗАГАЛЬНИЙ',
    fuel: 'БЕНЗИН',
    capacity: 2494,
    powerKwt: null,
    ownWeight: 1490,
    totalWeight: 1990,
    plateInferred: false
  }
}

describe('ResultCard a11y', () => {
  it('has no axe violations', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ResultCard data={data} />
        </MemoryRouter>
      </QueryClientProvider>
    )
    await expectNoA11yViolations(container)
  })
})
