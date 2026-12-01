import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, it } from 'vitest'

import { i18nReady } from '@/i18n'
import SearchField from '@/components/SearchField'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

describe('SearchField a11y', () => {
  it('has no axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <SearchField isRecognizing={false} onPickPhoto={() => {}} onPickVinPhoto={() => {}} />
      </MemoryRouter>
    )
    await expectNoA11yViolations(container)
  })
})
