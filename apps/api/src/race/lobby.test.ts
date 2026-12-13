import { AVATAR_COUNT, RACER_NAME_COUNT } from '@carplates/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { joinPlayer, makeRace, sent } from './race.test-utils.js'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('LobbyService join', () => {
  it('greets the player with welcome + the lobby and tells the others', async () => {
    const { lobby } = makeRace()
    const first = await joinPlayer(lobby)
    const joined = await lobby.join(null)
    if (!joined.ok) throw new Error('join failed')
    expect(sent(joined.out, 'welcome', joined.player.id)).toHaveLength(1)
    const snapshot = sent(joined.out, 'lobby', joined.player.id)[0]!.msg
    expect(snapshot.t === 'lobby' && snapshot.players.map(p => p.id).sort()).toEqual(
      [first.id, joined.player.id].sort()
    )
    const delta = sent(joined.out, 'delta')[0]!
    expect(delta.to).toBe('all')
    expect(delta.except).toBe(joined.player.id)
  })

  it('refuses a player when the lobby is full', async () => {
    const { lobby } = makeRace({ lobbyMax: 2 })
    await joinPlayer(lobby)
    await joinPlayer(lobby)
    expect(await lobby.join(null)).toEqual({ ok: false, error: 'lobby-full' })
  })

  it('gives different names and, up to AVATAR_COUNT players, different avatars', async () => {
    const { lobby } = makeRace()
    for (let i = 0; i < AVATAR_COUNT; i++) await joinPlayer(lobby)
    const players = await lobby.snapshot()
    expect(new Set(players.map(p => p.avatar)).size).toBe(AVATAR_COUNT)
    expect(new Set(players.map(p => p.name.id)).size).toBe(AVATAR_COUNT)
    expect(players.every(p => p.name.n === 1)).toBe(true)
    await joinPlayer(lobby)
    const counts = new Map<number, number>()
    for (const p of await lobby.snapshot()) counts.set(p.avatar, (counts.get(p.avatar) ?? 0) + 1)
    expect(Math.max(...counts.values())).toBe(2)
  })

  it('appends " 2", " 3" when a name is taken and reuses the smallest free number', async () => {
    const { lobby, store } = makeRace()
    const a = await lobby.join(null)
    if (!a.ok) throw new Error('join failed')
    const wanted = a.player.name.id
    expect(await lobby.assignName(undefined, wanted)).toEqual({ id: wanted, n: 2 })
    await store.putPlayer({
      ...(await lobby.get(a.player.id))!,
      id: 'second',
      name: { id: wanted, n: 2 },
      token: 'second-token'
    })
    expect(await lobby.assignName(undefined, wanted)).toEqual({ id: wanted, n: 3 })
    await lobby.remove(a.player.id)
    expect(await lobby.assignName(undefined, wanted)).toEqual({ id: wanted, n: 1 })
    // a player rerolling does not collide with their own current number
    expect(await lobby.assignName('second', wanted)).toEqual({ id: wanted, n: 1 })
  })

  it('numbers names once every nickname is in use', async () => {
    const { lobby } = makeRace({ lobbyMax: 1000 })
    for (let i = 0; i < RACER_NAME_COUNT; i++) await joinPlayer(lobby)
    expect(new Set((await lobby.snapshot()).map(p => p.name.id)).size).toBe(RACER_NAME_COUNT)
    const extra = await lobby.join(null)
    if (!extra.ok) throw new Error('join failed')
    expect(extra.player.name.n).toBe(2)
  })
})

describe('LobbyService reroll', () => {
  it('changes the name and avatar, at most once per 10 s', async () => {
    const { lobby } = makeRace()
    const { id } = await joinPlayer(lobby)
    const before = (await lobby.get(id))!
    const first = await lobby.reroll(id)
    expect(first.ok).toBe(true)
    const after = (await lobby.get(id))!
    expect(after.name).not.toEqual(before.name)
    vi.advanceTimersByTime(9000)
    expect(await lobby.reroll(id)).toEqual({ ok: false, error: 'rate-limited' })
    vi.advanceTimersByTime(1000)
    expect((await lobby.reroll(id)).ok).toBe(true)
  })

  it('never gives two players the same name and number', async () => {
    const { lobby } = makeRace()
    const ids: string[] = []
    for (let i = 0; i < 20; i++) ids.push((await joinPlayer(lobby)).id)
    for (const id of ids) await lobby.reroll(id)
    const keys = (await lobby.snapshot()).map(p => `${p.name.id}/${p.name.n}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('LobbyService idle kick', () => {
  it('warns after 3 minutes and kicks 30 s later', async () => {
    const { lobby } = makeRace()
    const { id } = await joinPlayer(lobby)
    vi.advanceTimersByTime(3 * 60_000 - 1)
    expect((await lobby.sweep()).out).toEqual([])
    vi.advanceTimersByTime(1)
    const warn = await lobby.sweep()
    expect(sent(warn.out, 'idle', id)).toHaveLength(1)
    vi.advanceTimersByTime(29_000)
    expect((await lobby.sweep()).removed).toEqual([])
    vi.advanceTimersByTime(1000)
    const kick = await lobby.sweep()
    expect(kick.removed).toEqual([id])
    expect(sent(kick.out, 'kick', id)).toHaveLength(1)
    expect(await lobby.get(id)).toBeNull()
  })

  it('an action answers "Still here?" and restarts the timer', async () => {
    const { lobby } = makeRace()
    const { id } = await joinPlayer(lobby)
    vi.advanceTimersByTime(3 * 60_000)
    await lobby.sweep()
    vi.advanceTimersByTime(20_000)
    await lobby.touch(id)
    vi.advanceTimersByTime(20_000)
    expect((await lobby.sweep()).removed).toEqual([])
    vi.advanceTimersByTime(3 * 60_000)
    expect(sent((await lobby.sweep()).out, 'idle', id)).toHaveLength(1)
  })

  it('leaves racing players to the room', async () => {
    const { lobby } = makeRace()
    const { id } = await joinPlayer(lobby)
    await lobby.setStatus(id, 'racing', 'room1')
    vi.advanceTimersByTime(10 * 60_000)
    expect(await lobby.sweep()).toEqual({ out: [], removed: [] })
  })
})

describe('LobbyService resume', () => {
  it('keeps the player when the token comes back within 5 s', async () => {
    const { lobby } = makeRace()
    const { id, token } = await joinPlayer(lobby)
    const name = (await lobby.get(id))!.name
    await lobby.disconnect(id)
    vi.advanceTimersByTime(5000)
    const resumed = await lobby.resume(token)
    expect(resumed.ok && resumed.player.id).toBe(id)
    expect(resumed.ok && resumed.player.name).toEqual(name)
    vi.advanceTimersByTime(60_000)
    expect((await lobby.sweep()).removed).toEqual([])
  })

  it('refuses a late or unknown token, and sweep removes the player', async () => {
    const { lobby } = makeRace()
    const { id, token } = await joinPlayer(lobby)
    await lobby.disconnect(id)
    vi.advanceTimersByTime(5001)
    expect(await lobby.resume(token)).toEqual({ ok: false, error: 'resume-failed' })
    expect(await lobby.resume('nope-nope-nope')).toEqual({ ok: false, error: 'resume-failed' })
    const swept = await lobby.sweep()
    expect(swept.removed).toEqual([id])
    expect(sent(swept.out, 'delta')[0]!.msg).toEqual({ t: 'delta', upsert: [], remove: [id] })
  })
})
