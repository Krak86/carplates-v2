import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import BrandLogo from './BrandLogo'

describe('BrandLogo', () => {
  it('renders no image for an upfitter make without a logo file (СКС)', () => {
    expect(render(<BrandLogo brand="СКС" size="lg" placeholder />).container.querySelector('img')).toBeNull()
    expect(render(<BrandLogo brand="СКС" size="sm" placeholder />).container.querySelector('img')).toBeNull()
  })
})
