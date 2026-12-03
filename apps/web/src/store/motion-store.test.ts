import { describe, expect, it } from 'vitest'

import { useMotionStore } from '@/store/motion-store'

describe('motion-store', () => {
  it('starts running without reduced motion', () => {
    expect(useMotionStore.getState().paused).toBe(false)
  })

  it('toggles the paused flag', () => {
    useMotionStore.getState().setPaused(true)
    expect(useMotionStore.getState().paused).toBe(true)
    useMotionStore.getState().setPaused(false)
    expect(useMotionStore.getState().paused).toBe(false)
  })
})
