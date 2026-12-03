import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import DataTableDisclosure from '@/components/charts/DataTableDisclosure'
import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

describe('DataTableDisclosure', () => {
  it('renders a real table with row headers and no axe violations', async () => {
    const { container } = render(
      <DataTableDisclosure
        caption="Fleet by region"
        columns={['Region', 'Cars']}
        rows={[
          ['Kyiv', '10'],
          ['Lviv', '5']
        ]}
      />
    )
    expect(screen.getByRole('table', { name: 'Fleet by region', hidden: true })).toBeTruthy()
    expect(screen.getAllByRole('rowheader', { hidden: true })).toHaveLength(2)
    await expectNoA11yViolations(container)
  })

  it('renders nothing without rows', () => {
    const { container } = render(<DataTableDisclosure caption="x" columns={['a']} rows={[]} />)
    expect(container.firstChild).toBeNull()
  })
})
