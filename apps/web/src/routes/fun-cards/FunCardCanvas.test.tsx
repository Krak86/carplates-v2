import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { randomFields } from './helpers'
import FunCardCanvas, { DRUNK_TILT_DEG } from './FunCardCanvas'
import { DEFAULT_STYLE } from './types'

vi.stubGlobal(
  'matchMedia',
  vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
)

const input = { doc: 'licence', fields: randomFields('licence'), style: DEFAULT_STYLE } as const

describe('FunCardCanvas drunk mode', () => {
  it('is calm by default: no sway, no glare', () => {
    const { container } = render(<FunCardCanvas input={input} photo={null} drunk={false} />)
    expect(container.querySelector('.fun-card-sway')).toBeNull()
    expect(container.querySelector('[aria-hidden]')).toBeNull()
  })

  it('sways and shows the pointer glare when drunk', () => {
    const { container } = render(<FunCardCanvas input={input} photo={null} drunk />)
    expect(container.querySelector('.fun-card-sway')).not.toBeNull()
    const glare = container.querySelector<HTMLElement>('[aria-hidden]')
    expect(glare?.style.background).toContain('--glow-x')
    expect(glare?.className).toContain('motion-reduce:hidden')
  })

  it('tilts far more than the result cards', () => {
    expect(DRUNK_TILT_DEG).toBeGreaterThan(1)
  })
})
