import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import UpfitterBaseChip from './UpfitterBaseChip'
import { i18nReady } from '@/i18n'

await i18nReady

const path = vi.hoisted(() => ({ value: null as string | null, args: [] as unknown[] }))
vi.mock(import('@/hooks/useCatalogPath'), () => ({
  useCatalogPath: (...args: unknown[]) => {
    path.args = args
    return path.value
  }
}))

function setup(brand: string | null, model: string | null) {
  return render(
    <MemoryRouter>
      <UpfitterBaseChip brand={brand} model={model} />
    </MemoryRouter>
  )
}

describe('UpfitterBaseChip', () => {
  it('links the base car page, looked up by the base pair', () => {
    path.value = '/cars/hyundai/i30'
    setup('СКС', 'HI30-ПС')
    const link = screen.getByRole('link', { name: 'based on HYUNDAI I30' })
    expect(link).toHaveAttribute('href', '/cars/hyundai/i30')
    expect(link.title).toContain('ТОВ «Спец-Ком-Сервіс»')
    expect(link.title).toContain('https://s-k-s.com.ua/')
    expect(path.args).toEqual(['HYUNDAI', 'I30'])
  })

  it('is plain text when the base has no page', () => {
    path.value = null
    setup('СКС', 'HI30-ПС')
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('based on HYUNDAI I30').title).toContain('ТОВ «Спец-Ком-Сервіс»')
  })

  it('renders nothing for an ordinary car or an unmapped code', () => {
    path.value = '/cars/bmw/x5'
    expect(setup('BMW', 'X5').container.innerHTML).toBe('')
    expect(setup('СКС', 'KIS-01').container.innerHTML).toBe('')
  })
})
