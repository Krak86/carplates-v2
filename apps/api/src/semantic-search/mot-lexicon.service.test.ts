import { buildMotLexicon } from '@carplates/shared'
import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { MotLexiconService } from './mot-lexicon.service.js'

const empty = buildMotLexicon([])
const filled = buildMotLexicon([{ key: 'vw/golf', makeNames: ['Volkswagen'], modelNames: ['Golf'] }])

/** Replaces the DB read with a scripted sequence of lexicons. */
const serviceReading = (...results: ReturnType<typeof buildMotLexicon>[]) => {
  const service = new MotLexiconService({} as DbService)
  const read = vi.fn()
  for (const r of results) read.mockResolvedValueOnce(r)
  ;(service as unknown as { read: typeof read }).read = read
  return { service, read }
}

describe('MotLexiconService', () => {
  it('does not cache an empty lexicon: a later non-empty read is picked up', async () => {
    const { service, read } = serviceReading(empty, filled)
    expect((await service.get()).models.size).toBe(0)
    expect((await service.get()).models.size).toBeGreaterThan(0)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('caches a lexicon with entries', async () => {
    const { service, read } = serviceReading(filled, empty)
    await service.get()
    expect((await service.get()).models.size).toBeGreaterThan(0)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('de-duplicates concurrent reads', async () => {
    const { service, read } = serviceReading(empty)
    await Promise.all([service.get(), service.get()])
    expect(read).toHaveBeenCalledTimes(1)
  })
})
