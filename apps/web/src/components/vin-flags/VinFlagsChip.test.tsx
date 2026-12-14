import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import VinFlagsChip from '@/components/vin-flags/VinFlagsChip'
import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

describe('VinFlagsChip', () => {
  it('renders nothing without flags', () => {
    expect(render(<VinFlagsChip flags={null} />).container.firstChild).toBeNull()
    expect(render(<VinFlagsChip flags={undefined} />).container.firstChild).toBeNull()
    expect(render(<VinFlagsChip flags={[]} />).container.firstChild).toBeNull()
  })

  it('shows one chip whose tooltip has a line per flag plus the disclaimer, without a verdict', async () => {
    const { container } = render(<VinFlagsChip flags={['multi_plate', 'year_char']} />)
    const chip = container.querySelector('span[title]')
    expect(chip).not.toBeNull()
    expect(screen.queryAllByText(/⚠️/)).toHaveLength(1)
    const lines = chip!.getAttribute('title')!.split('\n')
    expect(lines).toHaveLength(3)
    expect(lines.every(l => l.trim().length > 0 && !l.startsWith('vinFlags.'))).toBe(true)
    await expectNoA11yViolations(container)
  })
})
