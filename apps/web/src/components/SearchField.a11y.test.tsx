import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import { i18nReady } from '@/i18n'
import SearchField from '@/components/SearchField'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

function renderField() {
  return render(
    <MemoryRouter>
      <SearchField isRecognizing={false} onPickPhoto={() => {}} onPickVinPhoto={() => {}} />
    </MemoryRouter>
  )
}

describe('SearchField a11y', () => {
  it('has no axe violations', async () => {
    const { container } = renderField()
    await expectNoA11yViolations(container)
  })

  it('describes the accepted formats and turns off text correction', () => {
    renderField()
    const input = screen.getByRole('textbox')
    expect(input).toHaveAccessibleDescription(/17/)
    expect(input).toHaveAttribute('autocapitalize', 'characters')
    expect(input).toHaveAttribute('spellcheck', 'false')
    expect(input).toHaveAttribute('enterkeyhint', 'search')
  })
})
