import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import LiveAnnouncer from '@/components/LiveAnnouncer'
import { isSearchPath, pageNameOf, useRouteFocus } from '@/hooks/useRouteFocus'
import { useAnnouncerStore } from '@/store/announcer-store'

let go: (to: string) => void = () => {}

function Harness() {
  const navigate = useNavigate()
  go = to => void navigate(to)
  useRouteFocus()
  return (
    <>
      <LiveAnnouncer />
      <input aria-label="search" />
      <main id="main" tabIndex={-1} />
    </>
  )
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Harness />
    </MemoryRouter>
  )

describe('useRouteFocus', () => {
  beforeEach(() => {
    useAnnouncerStore.setState({ text: '', seq: 0 })
    document.title = 'Cars UA - Home'
  })

  it('classifies search paths', () => {
    expect(isSearchPath('/')).toBe(true)
    expect(isSearchPath('/BH4399EM')).toBe(true)
    expect(isSearchPath('/stats')).toBe(false)
    expect(isSearchPath('/cars')).toBe(false)
    expect(isSearchPath('/read/plates')).toBe(false)
  })

  it('extracts the page part of the title', () => {
    expect(pageNameOf('Cars UA - Statistics')).toBe('Statistics')
    expect(pageNameOf('Cars UA - AA1234BB - FORD FOCUS')).toBe('AA1234BB - FORD FOCUS')
    expect(pageNameOf('Cars UA')).toBe('Cars UA')
  })

  it('does nothing on the initial load', () => {
    renderAt('/stats')
    expect(document.activeElement).toBe(document.body)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('focuses <main> on a route change and announces the new title once', async () => {
    renderAt('/')
    act(() => go('/stats'))
    expect(document.activeElement).toBe(screen.getByRole('main'))
    act(() => {
      document.title = 'Cars UA - Statistics'
    })
    await waitFor(() => expect(screen.getByRole('status').textContent?.trim()).toBe('Statistics'))
    expect(useAnnouncerStore.getState().seq).toBe(1)
    // Later title changes on the same page (language switch, data) are not announced again.
    act(() => {
      document.title = 'Cars UA - Statistics 2'
    })
    await new Promise(r => setTimeout(r, 450))
    expect(useAnnouncerStore.getState().seq).toBe(1)
  })

  it('leaves focus alone between two search results and on a query-only change', () => {
    renderAt('/AA1111AA')
    const input = screen.getByLabelText('search')
    input.focus()
    act(() => go('/BB2222BB'))
    expect(document.activeElement).toBe(input)
    act(() => go('/BB2222BB?x=1'))
    expect(document.activeElement).toBe(input)
  })
})
