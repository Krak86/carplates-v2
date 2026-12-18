import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import FavoriteLabelsButton from '@/components/FavoriteLabelsButton'
import { favoritesQuery } from '@/lib/queries'

vi.mock(import('@/components/auth/use-session'), () => ({ useSession: () => ({ user: { id: 'u1' } }) }) as never)
vi.mock(import('@/components/use-favorite-labels'), () => ({
  useFavoriteLabels: () => [{ id: 'l1', name: 'Work', color: 0 }]
}))
vi.mock(import('@/components/use-favorite-tags-actions'), () => ({
  useFavoriteTagsActions: () => ({ toggle: vi.fn() })
}))

await i18nReady

function renderButton(): HTMLElement {
  const queryClient = new QueryClient()
  queryClient.setQueryData(favoritesQuery().queryKey, [
    { id: 'plate:AA0000AA', kind: 'plate', value: 'AA0000AA', label: null, date: 1 }
  ])
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <FavoriteLabelsButton kind="plate" value="AA0000AA" />
      </MemoryRouter>
    </QueryClientProvider>
  )
  return screen.getByRole('button', { name: 'Labels' })
}

describe('FavoriteLabelsButton keys', () => {
  beforeEach(() => {
    // jsdom has no layout: give the root a rect so the popover can be positioned.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 40, 30))
  })

  it('opens a dialog linked by aria-controls and moves focus to the first checkbox', () => {
    const button = renderButton()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(button)

    const dialog = screen.getByRole('dialog', { name: 'Labels of this favorite' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAttribute('aria-controls', dialog.id)
    expect(screen.getByRole('checkbox')).toHaveFocus()
  })

  it('Escape closes and returns focus to the button', () => {
    const button = renderButton()
    fireEvent.click(button)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })
})
