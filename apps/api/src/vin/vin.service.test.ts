import { BadGatewayException } from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { VinService } from './vin.service.js'

const VIN = 'KNDPMCAC7H7153233'
const registry = { vin: VIN, current: {}, history: [] }

/** `db.select().from().where().limit()` resolving to no rows (the VIN flags lookup finds nothing). */
const emptyDb = (rows: unknown[] = []) => {
  const chain: Record<string, unknown> = {}
  for (const m of ['select', 'from', 'where']) chain[m] = () => chain
  chain.limit = () => Promise.resolve(rows)
  return chain
}

const make = (found: boolean, rows: unknown[] = []) => {
  const service = new VinService({ db: emptyDb(rows) } as never, { recordVin: vi.fn() } as never)
  vi.spyOn(service as never as { lookupRegistry: () => unknown }, 'lookupRegistry').mockResolvedValue(
    found ? registry : undefined
  )
  return service
}

describe('VinService.decode when NHTSA is down', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('answers with the registry rows instead of a 502, and does not cache the empty decode', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503 })))
    const service = make(true)
    await expect(service.decode(VIN)).resolves.toMatchObject({ vin: VIN, results: [], registry })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ Results: [{ Variable: 'Make', Value: 'KIA' }] })))
    )
    await expect(service.decode(VIN)).resolves.toMatchObject({ results: [{ variable: 'Make', value: 'KIA' }] })
  })

  it('answers with the registry-learned VIN prefix when NHTSA is down and the registry has no row for the VIN', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503 })))
    const row = {
      n: 1466,
      brand: 'TOYOTA',
      model: 'COROLLA',
      modelShare: 1,
      fuel: 'БЕНЗИН',
      capacity: 1598,
      powerKw: 90,
      body: 'СЕДАН',
      yearMin: 2014,
      yearMax: 2017,
      specShare: 0.69
    }
    await expect(make(false, [row]).decode(VIN)).resolves.toMatchObject({ vin: VIN, results: [], vinPattern: row })
  })

  it('still throws 502 when the registry does not know the VIN', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503 })))
    await expect(make(false).decode(VIN)).rejects.toBeInstanceOf(BadGatewayException)
  })
})
