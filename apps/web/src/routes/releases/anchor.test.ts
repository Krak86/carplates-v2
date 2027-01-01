import { describe, expect, it } from 'vitest'

import { releaseAnchor } from '@/routes/releases/anchor'

describe('releaseAnchor', () => {
  it('reads the day and its month', () => {
    expect(releaseAnchor('#2026-12-31')).toEqual({ date: '2026-12-31', month: '2026-12' })
  })

  it('ignores anything else', () => {
    expect(releaseAnchor('')).toBeNull()
    expect(releaseAnchor('#sources')).toBeNull()
    expect(releaseAnchor('#2026-12')).toBeNull()
    expect(releaseAnchor('#2026-12-31x')).toBeNull()
  })
})
