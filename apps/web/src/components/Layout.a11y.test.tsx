import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, it } from 'vitest'

import { i18nReady } from '@/i18n'
import Layout from '@/components/Layout'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

describe('Layout a11y', () => {
  it('has no axe violations (shell: sidebar, header, <main>)', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Layout>
            <h1>Page</h1>
          </Layout>
        </MemoryRouter>
      </QueryClientProvider>
    )
    await expectNoA11yViolations(container)
  })
})
