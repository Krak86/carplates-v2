import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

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

  it('has a skip link as the first tab stop, pointing at <main>', async () => {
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
    const skip = screen.getByRole('link', { name: /skip to main content|перейти/i })
    // jsdom has no tab order: the first tabbable element in DOM order is the first tab stop.
    expect(container.querySelector('a[href], button, input, select, textarea, [tabindex="0"]')).toBe(skip)
    expect(skip.getAttribute('href')).toBe('#main')
    expect(screen.getByRole('main').id).toBe('main')
  })
})
