import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import CatalogBaseLine from './CatalogBaseLine'
import { i18nReady } from '@/i18n'

await i18nReady

function setup(model: Parameters<typeof CatalogBaseLine>[0]['model']) {
  return render(
    <MemoryRouter>
      <CatalogBaseLine model={model} />
    </MemoryRouter>
  )
}

describe('CatalogBaseLine', () => {
  it('links the base model page', () => {
    setup({ topBrand: 'СКС', topModel: 'RDS-02РП', base: { make: 'renault', model: 'logan', name: 'Renault Logan' } })
    expect(screen.getByRole('link', { name: 'based on Renault Logan' })).toHaveAttribute('href', '/cars/renault/logan')
  })

  it('is plain text when the base has no page', () => {
    setup({ topBrand: 'СКС', topModel: 'HI30-ПС', base: null })
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('based on HYUNDAI I30')).toBeInTheDocument()
  })

  it('renders nothing for an ordinary model', () => {
    expect(setup({ topBrand: 'BMW', topModel: 'X5' }).container.innerHTML).toBe('')
    expect(setup({ topBrand: 'BMW', topModel: 'X5', base: null }).container.innerHTML).toBe('')
  })
})
