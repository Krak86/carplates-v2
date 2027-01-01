import 'reflect-metadata'
import { describe, expect, it } from 'vitest'

import { PUBLIC_API_PATH_PREFIXES } from '@/openapi/public-doc.js'

import { isPartnerKeyPath } from './partner-throttler.guard.js'

describe('isPartnerKeyPath', () => {
  it('covers the public API and MCP', () => {
    for (const path of ['/api/stats', '/api/stats/top', '/api/catalog/:make', '/api/mcp']) {
      expect(isPartnerKeyPath(path)).toBe(true)
    }
  })

  // The Cloudflare rule `api-lookup-limit` (30 / 10 s per IP) sits on these paths and knows nothing about keys, so a key
  // path under them would never reach its promised tier.
  it('keeps key paths clear of the Cloudflare-limited lookups', () => {
    for (const prefix of [...PUBLIC_API_PATH_PREFIXES, '/api/mcp']) {
      expect(prefix).not.toMatch(/^\/api\/(plate|vin)/)
    }
  })

  it('leaves lookups, account and admin routes on the anonymous limits', () => {
    for (const path of ['/api/plate/:plate', '/api/vin/:vin', '/api/partners/keys', '/api/statsfoo', '/api/mcpx']) {
      expect(isPartnerKeyPath(path)).toBe(false)
    }
  })
})
