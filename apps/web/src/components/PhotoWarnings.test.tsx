import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { i18nReady } from '@/i18n'
import PhotoWarnings from '@/components/PhotoWarnings'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

const props = { maxDimension: 3200, showAccuracy: true }

describe('PhotoWarnings mismatch row', () => {
  it('shows the colour difference first, as a hint and never as an accusation', () => {
    const { container } = render(<PhotoWarnings {...props} mismatch={{ color: { photo: 'red', registry: 'white' } }} />)
    // The lead row is the first span with the text: the mismatch comes before the tips and the accuracy note.
    const text = container.querySelector('span.min-w-0')?.textContent ?? ''
    expect(text).toMatch(/red|червон|красн/i)
    expect(text).toMatch(/white|біл|бел/i)
    expect(text).not.toMatch(/fake|підроб|подд?ел/i)
    expect(text).not.toContain('—')
  })

  it('names the class difference', () => {
    const { container } = render(
      <PhotoWarnings {...props} mismatch={{ cls: { photo: 'motorcycle', registry: 'passenger' } }} />
    )
    expect(container.querySelector('span.min-w-0')?.textContent).toMatch(/motorcycle|мотоцикл/i)
  })

  it('adds no row without a mismatch', () => {
    const { container } = render(<PhotoWarnings {...props} mismatch={null} />)
    expect(container.querySelector('span.min-w-0')?.textContent).not.toMatch(/registry|реєстр|реестр/i)
  })

  it('has no accessibility violations with the row', async () => {
    const { container } = render(<PhotoWarnings {...props} mismatch={{ color: { photo: 'red', registry: 'white' } }} />)
    await expectNoA11yViolations(container)
  })
})
