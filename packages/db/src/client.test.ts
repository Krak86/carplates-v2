import { describe, expect, it, vi } from 'vitest'

import { buildPgOptions, createDb } from './client.js'

describe('buildPgOptions', () => {
  it('returns undefined when no server-side limit is set (ingest, scripts)', () => {
    expect(buildPgOptions({})).toBeUndefined()
    expect(buildPgOptions({ max: 5 })).toBeUndefined()
  })

  it('builds the libpq options string for the API limits', () => {
    expect(buildPgOptions({ statementTimeoutMs: 15000, idleInTransactionTimeoutMs: 30000, lockTimeoutMs: 5000 })).toBe(
      '-c statement_timeout=15000 -c idle_in_transaction_session_timeout=30000 -c lock_timeout=5000'
    )
  })

  it('keeps an explicit 0 (disabled), distinct from unset', () => {
    expect(buildPgOptions({ statementTimeoutMs: 0 })).toBe('-c statement_timeout=0')
  })
})

describe('createDb', () => {
  it('survives an error on an idle pool client (Postgres restarted) instead of crashing the process', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { pool, close } = createDb('postgres://u:p@127.0.0.1:1/none')
    // Without a listener EventEmitter throws on 'error'; node-postgres emits it for a broken idle client.
    expect(() => pool.emit('error', new Error('terminating connection due to administrator command'))).not.toThrow()
    expect(log).toHaveBeenCalledWith(expect.stringContaining('terminating connection due to administrator command'))
    await close()
    log.mockRestore()
  })
})
