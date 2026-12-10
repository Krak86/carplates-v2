import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  RECALL_HIGHLIGHT_MS,
  RECALL_JUMP_DELAY_MS,
  RECALL_JUMP_GIVE_UP_MS,
  RECALL_JUMP_RETRY_MS,
  useRecallFocus
} from './use-recall-focus'

describe('useRecallFocus', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('opens the row, scrolls to it and drops the highlight after a while', () => {
    document.body.innerHTML = '<ul><li id="recall-ca-2019-045"><details><summary>x</summary></details></li></ul>'
    const { result } = renderHook(() => useRecallFocus())
    expect(result.current.highlightedId).toBeNull()

    act(() => result.current.show({ market: 'ca', code: '2019-045' }))
    expect(result.current.focus).toEqual({ market: 'ca', code: '2019-045', nonce: 1 })
    expect(result.current.highlightedId).toBe('recall-ca-2019-045')

    act(() => void vi.advanceTimersByTime(RECALL_JUMP_DELAY_MS + RECALL_JUMP_RETRY_MS))
    expect(document.querySelector('details')?.hasAttribute('open')).toBe(true)
    expect(window.scrollTo).toHaveBeenCalledTimes(1)

    act(() => void vi.advanceTimersByTime(RECALL_HIGHLIGHT_MS))
    expect(result.current.highlightedId).toBeNull()
  })

  it('jumping to the same row again restarts it', () => {
    const { result } = renderHook(() => useRecallFocus())
    act(() => result.current.show({ market: 'rdw', code: 'A1' }))
    act(() => void vi.advanceTimersByTime(RECALL_JUMP_DELAY_MS + RECALL_HIGHLIGHT_MS))
    expect(result.current.highlightedId).toBeNull()
    act(() => result.current.show({ market: 'rdw', code: 'A1' }))
    expect(result.current.focus?.nonce).toBe(2)
    expect(result.current.highlightedId).toBe('recall-rdw-A1')
  })

  it('waits for a row that is mounted after the click (first click on a collapsed list)', () => {
    const { result } = renderHook(() => useRecallFocus())
    act(() => result.current.show({ market: 'rdw', code: 'LATE' }))
    act(() => void vi.advanceTimersByTime(RECALL_JUMP_DELAY_MS + RECALL_JUMP_RETRY_MS * 3))
    expect(window.scrollTo).not.toHaveBeenCalled()
    document.body.innerHTML = '<ul><li id="recall-rdw-LATE"><details><summary>x</summary></details></li></ul>'
    act(() => void vi.advanceTimersByTime(RECALL_JUMP_RETRY_MS * 3))
    expect(document.querySelector('details')?.hasAttribute('open')).toBe(true)
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the row is not in the lists', () => {
    const { result } = renderHook(() => useRecallFocus())
    act(() => result.current.show({ market: 'rdw', code: 'missing' }))
    act(() => void vi.advanceTimersByTime(RECALL_JUMP_GIVE_UP_MS + RECALL_JUMP_DELAY_MS))
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
})
