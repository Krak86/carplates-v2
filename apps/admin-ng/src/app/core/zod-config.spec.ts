import { z } from 'zod'

import '@/core/zod-config'

describe('zod config', () => {
  it('turns the JIT off, so a CSP without unsafe-eval sees no `new Function` probe', () => {
    expect(z.config().jitless).toBe(true)
  })
})
