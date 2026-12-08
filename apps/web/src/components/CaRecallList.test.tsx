import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { CaRecallsResponse } from '@carplates/shared'

import CaRecallList from '@/components/CaRecallList'
import { RECALLS_PREVIEW } from '@/components/RdwRecalls.helpers'
import { i18nReady } from '@/i18n'

await i18nReady

const recall = (n: number): NonNullable<CaRecallsResponse['match']>['recalls'][number] => ({
  code: `2019-${n}`,
  publishedAt: null,
  notification: null,
  category: null,
  system: 'Brakes',
  manufacturerNo: null,
  text: null,
  units: null,
  years: []
})
const data = {
  makeName: 'Volkswagen',
  modelName: 'Golf',
  total: 6,
  recalls: Array.from({ length: 6 }, (_, i) => recall(i + 1))
} as NonNullable<CaRecallsResponse['match']>

afterEach(cleanup)

describe('CaRecallList jump', () => {
  it('gives every row an id and shows only the preview by default', () => {
    const { container } = render(<CaRecallList data={data} year={2019} locale="en" />)
    expect(container.querySelectorAll('li')).toHaveLength(RECALLS_PREVIEW)
    expect(container.querySelector('#recall-ca-2019-1')).not.toBeNull()
  })

  it('expands the list for a row past the preview and rings the highlighted row', () => {
    const { container } = render(
      <CaRecallList
        data={data}
        year={2019}
        locale="en"
        focus={{ market: 'ca', code: '2019-5', nonce: 1 }}
        highlightedId="recall-ca-2019-5"
      />
    )
    expect(container.querySelectorAll('li')).toHaveLength(6)
    expect(container.querySelector('#recall-ca-2019-5')?.className).toContain('ring-2')
    expect(container.querySelector('#recall-ca-2019-1')?.className).not.toContain('ring-2')
  })

  it('stays collapsed for a row inside the preview or another market', () => {
    const { container, rerender } = render(
      <CaRecallList data={data} year={2019} locale="en" focus={{ market: 'ca', code: '2019-2', nonce: 1 }} />
    )
    expect(container.querySelectorAll('li')).toHaveLength(RECALLS_PREVIEW)
    rerender(<CaRecallList data={data} year={2019} locale="en" focus={{ market: 'rdw', code: '2019-5', nonce: 2 }} />)
    expect(container.querySelectorAll('li')).toHaveLength(RECALLS_PREVIEW)
  })
})
