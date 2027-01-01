import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import ModelNicknameChip from './ModelNicknameChip'
import { i18nReady } from '@/i18n'

await i18nReady

const setup = (brand: string | null, model: string | null) => render(<ModelNicknameChip brand={brand} model={model} />)

describe('ModelNicknameChip', () => {
  it('shows the family name with a hint', () => {
    setup('БАЗ', 'А079.14')
    expect(screen.getByText('«Еталон»').title).toBe('Family name of this model')
  })

  it('renders nothing for an unmapped vehicle', () => {
    expect(setup('BMW', 'X5').container.innerHTML).toBe('')
    expect(setup(null, null).container.innerHTML).toBe('')
  })

  it('renders nothing when the name repeats the brand', () => {
    expect(setup('ЕТАЛОН', 'А08116Ш').container.innerHTML).toBe('')
    expect(setup('ЕТАЛОН  А081.16', null).container.innerHTML).toBe('')
  })
})
