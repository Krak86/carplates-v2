import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'

import RecallTranslateAll from '@/components/RecallTranslateAll'
import { i18nReady } from '@/i18n'

beforeAll(async () => {
  await i18nReady
})

describe('RecallTranslateAll', () => {
  it('shows no label for text already in the UI language', () => {
    const { container } = render(<RecallTranslateAll texts={['Defect.', 'Remedy.']} from="en" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the label for text in another language', () => {
    render(<RecallTranslateAll texts={['Gebrek.', 'Oplossing.']} from="nl" />)
    expect(screen.getByText('Whole campaign:')).toBeTruthy()
  })
})
