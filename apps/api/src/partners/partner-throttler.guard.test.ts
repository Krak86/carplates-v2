import 'reflect-metadata'
import { describe, expect, it } from 'vitest'

import { isPartnerKeyPath } from './partner-throttler.guard.js'

describe('isPartnerKeyPath', () => {
  it('covers the public API and MCP', () => {
    for (const path of ['/api/stats', '/api/stats/top', '/api/catalog/:make', '/api/mcp']) {
      expect(isPartnerKeyPath(path)).toBe(true)
    }
  })

  it('leaves lookups, account and admin routes on the anonymous limits', () => {
    for (const path of ['/api/plate/:plate', '/api/vin/:vin', '/api/partners/keys', '/api/statsfoo', '/api/mcpx']) {
      expect(isPartnerKeyPath(path)).toBe(false)
    }
  })
})
