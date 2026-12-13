import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { joinPlayer, makeRace, sent } from './race.test-utils.js'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())

async function setup(limits = {}) {
  const race = makeRace(limits)
  const a = await joinPlayer(race.lobby)
  const b = await joinPlayer(race.lobby)
  const c = await joinPlayer(race.lobby)
  const d = await joinPlayer(race.lobby)
  const e = await joinPlayer(race.lobby)
  return { ...race, a, b, c, d, e }
}

const statusOf = async (race: Awaited<ReturnType<typeof setup>>, id: string) => (await race.lobby.get(id))!.status

describe('ChallengeService create', () => {
  it('tells both sides and marks them challenged', async () => {
    const r = await setup()
    const res = await r.challenges.create(r.a.id, r.b.id)
    if (!res.ok) throw new Error(res.error)
    expect(sent(res.out, 'challenge', r.b.id)).toHaveLength(1)
    expect(sent(res.out, 'challenged', r.a.id)).toHaveLength(1)
    expect(await statusOf(r, r.a.id)).toBe('challenged')
    expect(await statusOf(r, r.b.id)).toBe('challenged')
    expect(await statusOf(r, r.c.id)).toBe('free')
  })

  it('allows one outgoing challenge, not self, not unknown players', async () => {
    const r = await setup()
    expect((await r.challenges.create(r.a.id, r.b.id)).ok).toBe(true)
    expect(await r.challenges.create(r.a.id, r.c.id)).toEqual({ ok: false, error: 'already-challenging' })
    expect(await r.challenges.create(r.c.id, r.c.id)).toEqual({ ok: false, error: 'self' })
    expect(await r.challenges.create(r.c.id, 'ghost')).toEqual({ ok: false, error: 'unknown-player' })
    expect(await r.challenges.create('ghost', r.c.id)).toEqual({ ok: false, error: 'not-joined' })
  })

  it('tells a fourth challenger that the target is busy (3 pending incoming at most)', async () => {
    const r = await setup()
    for (const p of [r.a, r.b, r.c]) expect((await r.challenges.create(p.id, r.e.id)).ok).toBe(true)
    expect(await r.challenges.create(r.d.id, r.e.id)).toEqual({ ok: false, error: 'busy' })
  })
})

describe('ChallengeService answers', () => {
  it('expires after 30 s and frees both players', async () => {
    const r = await setup()
    await r.challenges.create(r.a.id, r.b.id)
    vi.advanceTimersByTime(29_999)
    expect(await r.challenges.sweep()).toEqual([])
    vi.advanceTimersByTime(1)
    const out = await r.challenges.sweep()
    expect(sent(out, 'challenge-end', r.a.id)[0]!.msg).toMatchObject({ reason: 'expired' })
    expect(sent(out, 'challenge-end', r.b.id)).toHaveLength(1)
    expect(await statusOf(r, r.a.id)).toBe('free')
    expect(await statusOf(r, r.b.id)).toBe('free')
  })

  it('a decline tells the challenger and blocks the same pair for 60 s', async () => {
    const r = await setup()
    await r.challenges.create(r.a.id, r.b.id)
    const [open] = await r.store.listChallenges()
    expect((await r.challenges.decline(open!.id, r.c.id)).ok).toBe(false)
    const declined = await r.challenges.decline(open!.id, r.b.id)
    expect(declined.ok && sent(declined.out, 'challenge-end', r.a.id)[0]!.msg).toMatchObject({ reason: 'declined' })
    expect(await r.challenges.create(r.a.id, r.b.id)).toEqual({ ok: false, error: 'cooldown' })
    // only that pair waits
    expect((await r.challenges.create(r.d.id, r.b.id)).ok).toBe(true)
    vi.advanceTimersByTime(59_999)
    expect(await r.challenges.create(r.a.id, r.b.id)).toEqual({ ok: false, error: 'cooldown' })
    vi.advanceTimersByTime(1)
    expect((await r.challenges.create(r.a.id, r.b.id)).ok).toBe(true)
  })

  it('the challenger can cancel; nobody else can', async () => {
    const r = await setup()
    await r.challenges.create(r.a.id, r.b.id)
    const [open] = await r.store.listChallenges()
    expect((await r.challenges.cancel(open!.id, r.b.id)).ok).toBe(false)
    const res = await r.challenges.cancel(open!.id, r.a.id)
    expect(res.ok && sent(res.out, 'challenge-end', r.b.id)[0]!.msg).toMatchObject({ reason: 'cancelled' })
    expect(await statusOf(r, r.b.id)).toBe('free')
  })

  it('accepting starts a race on one seed and ends every other open challenge', async () => {
    const r = await setup()
    await r.challenges.create(r.a.id, r.b.id)
    await r.challenges.create(r.c.id, r.b.id)
    await r.challenges.create(r.b.id, r.d.id)
    const open = (await r.store.listChallenges()).find(c => c.from === r.a.id)!
    expect((await r.challenges.accept(open.id, r.a.id)).ok).toBe(false) // only the target accepts
    const res = await r.challenges.accept(open.id, r.b.id)
    if (!res.ok) throw new Error(res.error)
    const startA = sent(res.out, 'start', r.a.id)[0]!.msg
    const startB = sent(res.out, 'start', r.b.id)[0]!.msg
    expect(startA).toMatchObject({ t: 'start', slot: 0 })
    expect(startB).toMatchObject({ t: 'start', slot: 1 })
    expect((startA as { seed: number }).seed).toBe((startB as { seed: number }).seed)
    expect((startA as { startAt: number }).startAt).toBe(Date.now() + 6000)
    expect(await r.store.listChallenges()).toEqual([])
    expect(sent(res.out, 'challenge-end', r.c.id)[0]!.msg).toMatchObject({ reason: 'unavailable' })
    expect(sent(res.out, 'challenge-end', r.d.id)[0]!.msg).toMatchObject({ reason: 'cancelled' })
    expect(await statusOf(r, r.a.id)).toBe('racing')
    expect(await statusOf(r, r.c.id)).toBe('free')
    expect(await statusOf(r, r.d.id)).toBe('free')
    expect(await r.challenges.create(r.c.id, r.a.id)).toEqual({ ok: false, error: 'busy' })
  })

  it('keeps the challenge open when every track is taken', async () => {
    const r = await setup({ roomsMax: 1 })
    await r.challenges.create(r.a.id, r.b.id)
    await r.challenges.create(r.c.id, r.d.id)
    const [first, second] = await r.store.listChallenges()
    expect((await r.challenges.accept(first!.id, first!.to)).ok).toBe(true)
    expect(await r.challenges.accept(second!.id, second!.to)).toEqual({ ok: false, error: 'rooms-full' })
    expect(await r.store.getChallenge(second!.id)).not.toBeNull()
  })

  it('cannot accept after it expired', async () => {
    const r = await setup()
    await r.challenges.create(r.a.id, r.b.id)
    const [open] = await r.store.listChallenges()
    vi.advanceTimersByTime(30_000)
    expect(await r.challenges.accept(open!.id, r.b.id)).toEqual({ ok: false, error: 'unknown-challenge' })
  })
})

describe('ChallengeService drop', () => {
  it('ends the challenges of a player who left and tells the other side', async () => {
    const r = await setup()
    await r.challenges.create(r.a.id, r.b.id)
    const out = await r.challenges.drop(r.a.id)
    expect(sent(out, 'challenge-end', r.b.id)).toHaveLength(1)
    expect(await statusOf(r, r.b.id)).toBe('free')
  })

  it('sweep ends a challenge whose player vanished', async () => {
    const r = await setup()
    await r.challenges.create(r.a.id, r.b.id)
    await r.lobby.remove(r.b.id)
    const out = await r.challenges.sweep()
    expect(sent(out, 'challenge-end', r.a.id)[0]!.msg).toMatchObject({ reason: 'unavailable' })
    expect(sent(out, 'challenge-end', r.b.id)).toHaveLength(0)
  })
})
