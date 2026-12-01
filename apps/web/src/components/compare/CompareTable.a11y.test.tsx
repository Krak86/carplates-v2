import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, it } from 'vitest'

import { i18nReady } from '@/i18n'
import CompareTable from '@/components/compare/CompareTable'
import type { CompareSection } from '@/components/compare/rows'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

const sections: CompareSection[] = [
  {
    group: 'engine',
    pending: false,
    rows: [
      {
        id: 'power',
        group: 'engine',
        labelKey: 'compare.row.power',
        values: [110, 150],
        valueKind: 'number',
        direction: 'higher',
        source: 'registry'
      },
      {
        id: 'fuel',
        group: 'engine',
        labelKey: 'compare.row.fuel',
        values: ['БЕНЗИН', 'ДИЗЕЛЬНЕ ПАЛИВО'],
        valueKind: 'fuel',
        direction: 'neutral',
        source: 'registry'
      }
    ]
  },
  { group: 'safety', pending: true, rows: [] }
]

describe('CompareTable a11y', () => {
  it('has no axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <CompareTable sections={sections} names={['Focus', 'Golf']} diffOnly={false} electric={false} />
      </MemoryRouter>
    )
    await expectNoA11yViolations(container)
  })
})
