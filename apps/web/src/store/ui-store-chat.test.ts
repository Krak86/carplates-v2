import { beforeEach, describe, expect, it } from 'vitest'

import { useUiStore } from './ui-store'

describe('useUiStore chat prefill', () => {
  beforeEach(() => useUiStore.setState({ chatOpen: false, chatPrefill: '' }))

  it('openChat opens the drawer with a masked, capped prefill', () => {
    useUiStore.getState().openChat('check WVWZZZ1KZAW123456 ' + 'x'.repeat(2000))
    const s = useUiStore.getState()
    expect(s.chatOpen).toBe(true)
    expect(s.chatPrefill).not.toContain('WVWZZZ1KZAW123456')
    expect(s.chatPrefill.length).toBeLessThanOrEqual(1000)
  })

  it('openChat without text opens an empty chat', () => {
    useUiStore.getState().openChat()
    expect(useUiStore.getState()).toMatchObject({ chatOpen: true, chatPrefill: '' })
  })

  it('closing clears the prefill so it is not reused', () => {
    useUiStore.getState().openChat('hello')
    useUiStore.getState().setChatOpen(false)
    expect(useUiStore.getState()).toMatchObject({ chatOpen: false, chatPrefill: '' })
  })
})
