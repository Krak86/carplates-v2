import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import ColumnChart from '@/components/charts/ColumnChart'
import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

describe('ColumnChart a11y', () => {
  it('has a labelled image plus the same numbers as a table', async () => {
    const { container } = render(
      <ColumnChart
        ariaLabel="Crashes by hour"
        formatTick={v => String(v)}
        columns={[
          { key: 'a', label: '00', value: 3, title: '00: 3' },
          { key: 'b', label: '01', value: 5, title: '01: 5' }
        ]}
      />
    )
    expect(screen.getByRole('img', { name: 'Crashes by hour' })).toBeTruthy()
    expect(screen.getByRole('table', { name: 'Crashes by hour', hidden: true })).toBeTruthy()
    expect(screen.getAllByRole('rowheader', { hidden: true })).toHaveLength(2)
    await expectNoA11yViolations(container)
  })
})
