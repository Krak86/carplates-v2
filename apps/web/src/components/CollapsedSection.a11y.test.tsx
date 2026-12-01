import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, it } from 'vitest'

import { i18nReady } from '@/i18n'
import FuelEconomy from '@/components/FuelEconomy'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

// N1 (docs/accessibility-plan.md): a collapsed section is `aria-hidden`, so its focusable children must be `inert`
// too (axe `aria-hidden-focus`). FuelEconomy stands for the whole `grid-template-rows` collapse family.
describe('collapsed section a11y', () => {
  it('keeps no focusable child inside the hidden region', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <FuelEconomy brand="TOYOTA" model="CAMRY" year={2018} />
        </MemoryRouter>
      </QueryClientProvider>
    )
    const hidden = container.querySelector('[aria-hidden="true"][inert]')
    if (!hidden) throw new Error('the collapsed region must be both aria-hidden and inert')
    await expectNoA11yViolations(container)
  })
})
