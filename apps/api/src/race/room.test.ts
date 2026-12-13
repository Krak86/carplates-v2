import { RACE_MAX_SPEED } from '@carplates/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { joinPlayer, makeRace, sent } from './race.test-utils.js'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())

async function startRace(limits = {}) {
  const race = makeRace(limits)
  const a = await joinPlayer(race.lobby)
  const b = await joinPlayer(race.lobby)
  const created = await race.rooms.create(a.id, b.id)
  if (!created.ok) throw new Error(created.error)
  return { ...race, a, b, room: created.room, createOut: created.out }
}
type Race = Awaited<ReturnType<typeof startRace>>

/** Move to `ms` after the green light. */
const atMs = (room: { startAt: number }, ms: number) => vi.setSystemTime(room.startAt + ms)

describe('RoomService create', () => {
  it('gives both players the seed, the start time and the other player', async () => {
    const r = await startRace()
    expect(sent(r.createOut, 'start')).toHaveLength(2)
    expect(sent(r.createOut, 'start')[0]!.msg).toMatchObject({ finishKm: 10 }) // the client ends the drive where the server checks
    expect(r.room.startAt).toBe(Date.now() + 6000)
    expect((await r.lobby.get(r.a.id))!.roomId).toBe(r.room.id)
    expect(await r.rooms.count()).toBe(1)
  })

  it('refuses a race over the limit', async () => {
    const r = makeRace({ roomsMax: 1 })
    const [a, b, c, d] = [
      await joinPlayer(r.lobby),
      await joinPlayer(r.lobby),
      await joinPlayer(r.lobby),
      await joinPlayer(r.lobby)
    ]
    expect((await r.rooms.create(a.id, b.id)).ok).toBe(true)
    expect(await r.rooms.create(c.id, d.id)).toEqual({ ok: false, error: 'rooms-full' })
  })
})

describe('RoomService resend', () => {
  it('sends each racer the same start again, with their own slot and the other player', async () => {
    const r = await startRace()
    const [forA, forB] = [await r.rooms.resend(r.a.id), await r.rooms.resend(r.b.id)]
    const [origA, origB] = [sent(r.createOut, 'start', r.a.id)[0]!, sent(r.createOut, 'start', r.b.id)[0]!]
    expect(forA).toEqual([origA])
    expect(forB).toEqual([origB])
    expect(forA[0]!.msg).toMatchObject({ slot: 0, seed: r.room.seed, startAt: r.room.startAt })
  })

  it('adds the last accepted position once the car has reported one, so a reloaded client continues from there', async () => {
    const r = await startRace()
    expect((await r.rooms.resend(r.a.id))[0]!.msg).not.toHaveProperty('resume')
    atMs(r.room, 2000)
    await r.rooms.state(r.a.id, { z: 5000, x: 0.25, speed: 1000 })
    expect((await r.rooms.resend(r.a.id))[0]!.msg).toMatchObject({ resume: { z: 5000, x: 0.25 } })
  })

  it('sends nothing to a player who is not racing, or once the race is over', async () => {
    const r = await startRace()
    const c = await joinPlayer(r.lobby)
    expect(await r.rooms.resend(c.id)).toEqual([])
    await r.rooms.forfeit(r.a.id)
    expect(await r.rooms.resend(r.b.id)).toEqual([])
  })
})

describe('RoomService state', () => {
  it('relays a plausible update to the opponent only', async () => {
    const r = await startRace()
    atMs(r.room, 1000)
    const res = await r.rooms.state(r.a.id, { z: 5000, x: 0.2, speed: 8000 })
    expect(res.error).toBeUndefined()
    expect(res.out).toEqual([{ to: r.b.id, msg: { t: 'opp-state', z: 5000, x: 0.2, speed: 8000, at: Date.now() } }])
  })

  it('drops a teleport, a speed above the top speed and a car off the verge', async () => {
    const r = await startRace()
    atMs(r.room, 1000)
    expect((await r.rooms.state(r.a.id, { z: 500_000, x: 0, speed: 1000 })).error).toBe('bad-message')
    expect((await r.rooms.state(r.a.id, { z: 100, x: 0, speed: RACE_MAX_SPEED * 2 })).error).toBe('bad-message')
    expect((await r.rooms.state(r.a.id, { z: 100, x: 9, speed: 100 })).error).toBe('bad-message')
    expect((await r.rooms.state(r.a.id, { z: 100, x: 0, speed: 100 })).error).toBeUndefined()
  })

  it('catches a car creeping faster than full speed, not just a single jump', async () => {
    const r = await startRace()
    let z = 0
    let rejected = false
    for (let i = 0; i < 80 && !rejected; i++) {
      atMs(r.room, i * 100)
      z += 2000 // 20 000 u/s against a 12 000 u/s top speed
      rejected = (await r.rooms.state(r.a.id, { z, x: 0, speed: 1000 })).error === 'bad-message'
    }
    expect(rejected).toBe(true)
  })

  it('forfeits a player after 5 implausible updates', async () => {
    const r = await startRace()
    atMs(r.room, 1000)
    let last: Awaited<ReturnType<typeof r.rooms.state>> | undefined
    for (let i = 0; i < 5; i++) last = await r.rooms.state(r.a.id, { z: 9e6, x: 0, speed: 0 })
    expect(sent(last!.out, 'result', r.b.id)[0]!.msg).toMatchObject({ winner: r.b.id, reason: 'forfeit' })
    expect(await r.rooms.count()).toBe(0)
    expect((await r.lobby.get(r.a.id))!.status).toBe('free')
  })

  it('refuses a player who is not in a race', async () => {
    const r = await startRace()
    const c = await joinPlayer(r.lobby)
    expect((await r.rooms.state(c.id, { z: 0, x: 0, speed: 0 })).error).toBe('not-in-room')
  })
})

describe('RoomService hit', () => {
  async function close(r: Race) {
    atMs(r.room, 10_000)
    await r.rooms.state(r.a.id, { z: 50_000, x: 0, speed: 8000 })
    await r.rooms.state(r.b.id, { z: 50_500, x: 0.1, speed: 8000 })
  }

  it('relays a contact between close cars', async () => {
    const r = await startRace()
    await close(r)
    const res = await r.rooms.hit(r.a.id, { id: 1, side: 0, rear: true })
    expect(res.out).toEqual([{ to: r.b.id, msg: { t: 'opp-hit', id: 1, side: 0, rear: true } }])
  })

  it('accepts at most one hit per 0.5 s and never the same id twice', async () => {
    const r = await startRace()
    await close(r)
    await r.rooms.hit(r.a.id, { id: 1, side: 0, rear: true })
    expect((await r.rooms.hit(r.a.id, { id: 2, side: 0, rear: true })).error).toBe('rate-limited')
    vi.advanceTimersByTime(500)
    expect((await r.rooms.hit(r.a.id, { id: 1, side: 0, rear: true })).out).toEqual([]) // duplicate id
    expect((await r.rooms.hit(r.a.id, { id: 2, side: 1, rear: false })).out).toHaveLength(1)
  })

  it('ignores a hit when the cars are far apart or have not reported yet', async () => {
    const r = await startRace()
    atMs(r.room, 10_000)
    expect((await r.rooms.hit(r.a.id, { id: 1, side: 0, rear: true })).error).toBe('bad-message')
    await r.rooms.state(r.a.id, { z: 50_000, x: 0, speed: 8000 })
    await r.rooms.state(r.b.id, { z: 60_000, x: 0, speed: 8000 })
    expect((await r.rooms.hit(r.a.id, { id: 1, side: 0, rear: true })).error).toBe('bad-message')
  })
})

describe('RoomService finish and forfeit', () => {
  it('the first to finish wins, with the server time; both go back to free', async () => {
    const r = await startRace({ finishZ: 100_000 })
    atMs(r.room, 9000)
    await r.rooms.state(r.a.id, { z: 100_000, x: 0, speed: 12_000 })
    expect((await r.rooms.finish(r.b.id)).error).toBe('bad-message') // has not driven the distance
    atMs(r.room, 9500)
    const res = await r.rooms.finish(r.a.id)
    expect(sent(res.out, 'result', r.b.id)[0]!.msg).toEqual({
      t: 'result',
      winner: r.a.id,
      timeMs: 9500,
      reason: 'finish'
    })
    expect(sent(res.out, 'result', r.a.id)).toHaveLength(1)
    expect(await r.rooms.count()).toBe(0)
    expect((await r.lobby.get(r.b.id))!.status).toBe('free')
  })

  it('a forfeit gives the win to the other player', async () => {
    const r = await startRace()
    const res = await r.rooms.forfeit(r.a.id)
    expect(sent(res.out, 'result', r.b.id)[0]!.msg).toMatchObject({ winner: r.b.id, reason: 'forfeit' })
  })

  it('a finished race does not count a second finish', async () => {
    const r = await startRace({ finishZ: 1000 })
    atMs(r.room, 5000)
    await r.rooms.state(r.a.id, { z: 1000, x: 0, speed: 10 })
    await r.rooms.finish(r.a.id)
    expect((await r.rooms.finish(r.a.id)).error).toBe('not-in-room')
  })
})

describe('RoomService sweep', () => {
  it('forfeits a player silent for 45 s after the green light', async () => {
    const r = await startRace()
    atMs(r.room, 1000)
    await r.rooms.state(r.a.id, { z: 100, x: 0, speed: 100 })
    atMs(r.room, 44_999)
    await r.rooms.state(r.b.id, { z: 200, x: 0, speed: 100 })
    atMs(r.room, 45_000)
    const out = await r.rooms.sweep()
    // a spoke last at 1 s: 44 s of silence is fine, but b is the one who has spoken more recently
    expect(out).toEqual([])
    atMs(r.room, 46_000)
    const late = await r.rooms.sweep()
    expect(sent(late, 'result', r.b.id)[0]!.msg).toMatchObject({ winner: r.b.id, reason: 'idle' })
  })

  it('forfeits a parked player who keeps sending updates', async () => {
    const r = await startRace()
    for (let t = 1000; t <= 46_000; t += 5000) {
      atMs(r.room, t)
      await r.rooms.state(r.a.id, { z: 0, x: -0.5, speed: 0 }) // parked, still chatting
      await r.rooms.state(r.b.id, { z: t, x: 0.5, speed: 1000 })
    }
    atMs(r.room, 46_000)
    const out = await r.rooms.sweep()
    expect(sent(out, 'result', r.b.id)[0]!.msg).toMatchObject({ winner: r.b.id, reason: 'idle' })
  })

  it('ends a race at the 10 minute cap with no winner', async () => {
    const r = await startRace({ raceIdleMs: 10 * 60_000 })
    atMs(r.room, 10 * 60_000 - 1)
    expect(await r.rooms.sweep()).toEqual([])
    atMs(r.room, 10 * 60_000)
    const out = await r.rooms.sweep()
    expect(sent(out, 'result', r.a.id)[0]!.msg).toMatchObject({ winner: null, reason: 'cap' })
    expect(await r.rooms.count()).toBe(0)
  })

  it('forfeits a player who dropped out of the lobby (race resume window over)', async () => {
    const r = await startRace()
    await r.lobby.disconnect(r.a.id)
    vi.advanceTimersByTime(r.limits.raceResumeMs - 1)
    await r.lobby.sweep()
    expect(await r.rooms.sweep()).toEqual([]) // still inside the window: the room waits
    vi.advanceTimersByTime(2)
    await r.lobby.sweep()
    const out = await r.rooms.sweep()
    expect(sent(out, 'result', r.b.id)[0]!.msg).toMatchObject({ winner: r.b.id, reason: 'disconnect' })
  })

  it('a player who resumes in time keeps the race', async () => {
    const r = await startRace()
    await r.lobby.disconnect(r.a.id)
    vi.advanceTimersByTime(25_000) // well past the lobby's 5 s, inside the race's window
    expect((await r.lobby.resume(r.a.token)).ok).toBe(true)
    await r.lobby.sweep()
    expect(await r.rooms.sweep()).toEqual([])
    expect((await r.lobby.get(r.a.id))!.roomId).toBe(r.room.id)
  })
})
