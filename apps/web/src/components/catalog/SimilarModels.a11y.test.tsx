import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { toSemanticLang } from '@/components/semantic/helpers'
import i18n, { i18nReady } from '@/i18n'
import * as api from '@/lib/api'
import { expectNoA11yViolations } from '@/test/axe'

import SimilarModels from './SimilarModels'

await i18nReady

const answer = (models: { make: string; model: string; title: string; distance: number }[]) => ({
  make: 'volkswagen',
  model: 'golf',
  lang: 'ua' as const,
  models
})

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SimilarModels make="volkswagen" model="golf" />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('SimilarModels', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('lists neighbours as links to their model pages, axe clean', async () => {
    const spy = vi
      .spyOn(api, 'getSimilarModels')
      .mockResolvedValue(answer([{ make: 'skoda', model: 'octavia', title: 'Skoda Octavia', distance: 0.1 }]))
    const { container } = renderSection()
    const link = await screen.findByRole('link', { name: 'Skoda Octavia' })
    expect(link).toHaveAttribute('href', '/cars/skoda/octavia')
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(spy).toHaveBeenCalledWith('volkswagen', 'golf', toSemanticLang(i18n.language), expect.anything())
    await expectNoA11yViolations(container)
  })

  it('renders nothing without neighbours or on an error', async () => {
    const spy = vi.spyOn(api, 'getSimilarModels').mockResolvedValue(answer([]))
    const { container } = renderSection()
    await waitFor(() => expect(spy).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()

    spy.mockRejectedValue(new api.ApiError(503, 'busy'))
    const failed = renderSection()
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2))
    expect(failed.container).toBeEmptyDOMElement()
  })
})
