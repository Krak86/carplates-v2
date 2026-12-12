import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { PhotoModelCar } from '@carplates/shared'

import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'

import PhotoModelGuesses from './PhotoModelGuesses'

await i18nReady

const guess = (make: string, model: string, score: number) => ({
  make,
  model,
  makeName: make[0]?.toUpperCase() + make.slice(1),
  modelName: model[0]?.toUpperCase() + model.slice(1),
  score
})
const box = { x: 0.1, y: 0.1, w: 0.4, h: 0.4 }
const car = (...guesses: ReturnType<typeof guess>[]): PhotoModelCar => ({ box, guesses })

const renderCards = (cars: PhotoModelCar[]) =>
  render(
    <MemoryRouter>
      <PhotoModelGuesses cars={cars} />
    </MemoryRouter>
  )

describe('PhotoModelGuesses', () => {
  it('links the top guess and the alternatives to their catalog pages, axe clean', async () => {
    const { container } = renderCards([car(guess('dodge', 'challenger', 0.9), guess('dodge', 'charger', 0.2))])
    expect(screen.getByRole('link', { name: 'Dodge Challenger' }).getAttribute('href')).toBe('/cars/dodge/challenger')
    expect(screen.getByRole('link', { name: 'Dodge Charger' }).getAttribute('href')).toBe('/cars/dodge/charger')
    await expectNoA11yViolations(container)
  })

  it('numbers the cards when the photo has several cars', () => {
    renderCards([car(guess('dodge', 'challenger', 0.9)), car(guess('ford', 'mustang', 0.8))])
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
    expect(document.body.textContent).toMatch(/2/)
  })

  it('renders nothing without cars', () => {
    const { container } = renderCards([])
    expect(container.firstChild).toBeNull()
  })
})
