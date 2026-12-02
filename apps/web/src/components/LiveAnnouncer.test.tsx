import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import LiveAnnouncer from '@/components/LiveAnnouncer'
import { announce, useAnnouncerStore } from '@/store/announcer-store'

describe('LiveAnnouncer', () => {
  beforeEach(() => useAnnouncerStore.setState({ text: '', seq: 0 }))

  it('is an always-mounted polite status region', () => {
    render(<LiveAnnouncer />)
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(region.textContent).toBe('')
  })

  it('shows the message and changes the DOM text when the same message repeats', () => {
    render(<LiveAnnouncer />)
    const region = screen.getByRole('status')
    act(() => announce('Found: AA1234BB'))
    const first = region.textContent
    act(() => announce('Found: AA1234BB'))
    expect(region.textContent?.trim()).toBe('Found: AA1234BB')
    expect(region.textContent).not.toBe(first)
  })
})
