import { describe, expect, it } from 'vitest'

import { useMotionStore } from '@/store/motion-store'

describe('motion-store', () => {
  it('starts running without reduced motion', () => {
    expect(useMotionStore.getState().paused).toBe(false)
    expect(document.documentElement.dataset.motionPaused).toBeUndefined()
  })

  it('mirrors the paused flag onto <html> for the CSS animations', () => {
    useMotionStore.getState().setPaused(true)
    expect(document.documentElement.dataset.motionPaused).toBe('')
    useMotionStore.getState().setPaused(false)
    expect(document.documentElement.dataset.motionPaused).toBeUndefined()
  })
})
