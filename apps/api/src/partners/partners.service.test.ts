import { ConflictException, NotFoundException } from '@nestjs/common'
import { PARTNER_KEYS_MAX_ACTIVE, partnerKeyCreatedResponseSchema } from '@carplates/shared'
import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '@/db/db.service.js'

import { hashPartnerKey, partnerKeyPrefix } from './helpers.js'
import { PartnersService } from './partners.service.js'

const USER = '11111111-1111-4111-8111-111111111111'
const ID = '22222222-2222-4222-8222-222222222222'
const CREATED = new Date('2026-12-29T10:00:00.000Z')

type Inserted = { userId: string; name: string; keyPrefix: string; keyHash: string }

/** The chains the service calls, over `active` existing keys; `revoked` = the rows the revoke UPDATE matches. */
function setup({ active = 0, revoked = [{ id: ID }] } = {}) {
  const values = vi.fn((row: Inserted) => ({
    returning: () => Promise.resolve([{ ...row, id: ID, dailyQuota: 10_000, createdAt: CREATED, revokedAt: null }])
  }))
  const tx = {
    execute: vi.fn(() => Promise.resolve()),
    select: () => ({ from: () => ({ where: () => Promise.resolve([{ n: active }]) }) }),
    insert: () => ({ values })
  }
  const db = {
    transaction: (run: (t: typeof tx) => unknown) => run(tx),
    update: () => ({ set: () => ({ where: () => ({ returning: () => Promise.resolve(revoked) }) }) })
  }
  return { service: new PartnersService({ db } as unknown as DbService), values, tx }
}

describe('PartnersService', () => {
  it('returns the key once and stores only its hash and prefix', async () => {
    const { service, values, tx } = setup()
    const created = partnerKeyCreatedResponseSchema.parse(await service.create(USER, 'My shop'))

    expect(values).toHaveBeenCalledWith({
      userId: USER,
      name: 'My shop',
      keyPrefix: partnerKeyPrefix(created.key),
      keyHash: hashPartnerKey(created.key)
    })
    expect(JSON.stringify(values.mock.calls)).not.toContain(created.key)
    expect(created).toMatchObject({ id: ID, createdAt: CREATED.toISOString(), revokedAt: null })
    expect(tx.execute).toHaveBeenCalledOnce()
  })

  it('refuses a key over the cap without inserting', async () => {
    const { service, values } = setup({ active: PARTNER_KEYS_MAX_ACTIVE })
    await expect(service.create(USER, 'One more')).rejects.toThrow(ConflictException)
    expect(values).not.toHaveBeenCalled()
  })

  it('answers 404 when the revoke matches no row of this user', async () => {
    await expect(setup({ revoked: [] }).service.revoke(USER, ID)).rejects.toThrow(NotFoundException)
    await expect(setup().service.revoke(USER, ID)).resolves.toBeUndefined()
  })
})
