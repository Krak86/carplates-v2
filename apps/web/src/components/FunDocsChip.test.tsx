import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import FunDocsChip from './FunDocsChip'
import { i18nReady } from '@/i18n'

const online = vi.hoisted(() => ({ value: true }))
vi.mock(import('@/hooks/useOnlineStatus'), () => ({ useOnlineStatus: () => online.value }))

function setup(props: Parameters<typeof FunDocsChip>[0]) {
  return render(
    <MemoryRouter>
      <FunDocsChip {...props} />
    </MemoryRouter>
  )
}

describe('FunDocsChip', () => {
  it('opens a menu of three documents linking with the plate', async () => {
    await i18nReady
    online.value = true
    setup({ plate: 'AX1151IB' })
    fireEvent.click(screen.getByRole('button'))
    const hrefs = screen.getAllByRole('link').map(a => a.getAttribute('href'))
    expect(hrefs).toEqual([
      '/fun-cards?doc=licence&plate=AX1151IB',
      '/fun-cards?doc=registration&plate=AX1151IB',
      '/fun-cards?doc=policy&plate=AX1151IB'
    ])
  })

  it('falls back to the VIN, and is hidden offline or without a car', () => {
    online.value = true
    setup({ vin: 'WBA3A5C50DF123456' })
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getAllByRole('link')[0]?.getAttribute('href')).toContain('vin=WBA3A5C50DF123456')
    online.value = false
    const offline = setup({ plate: 'AX1151IB' })
    expect(offline.container.innerHTML).toBe('')
    online.value = true
    expect(setup({}).container.innerHTML).toBe('')
  })
})
