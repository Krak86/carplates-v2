import { Logger } from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RaceMetricsService } from './race.metrics.js'
import { joinPlayer, makeRace } from './race.test-utils.js'

afterEach(() => vi.restoreAllMocks())

const setup = () => {
  const race = makeRace()
  return { ...race, metrics: new RaceMetricsService(race.lobby, race.rooms, race.limits) }
}

describe('RaceMetricsService', () => {
  it('counts online players and active races from the store, and sockets from the gateway', async () => {
    const t = setup()
    const [a, b] = [await joinPlayer(t.lobby), await joinPlayer(t.lobby)]
    await t.rooms.create(a.id, b.id)
    t.metrics.connectionOpened()
    t.metrics.connectionOpened()
    t.metrics.connectionClosed()
    expect(await t.metrics.snapshot()).toMatchObject({
      online: 2,
      lobbyMax: 200,
      activeRaces: 1,
      roomsMax: 50,
      connections: 1
    })
  })

  it('smooths the message rate and keeps the peak', async () => {
    const t = setup()
    const start = Date.now()
    for (let i = 0; i < 100; i++) t.metrics.message()
    t.metrics.tick(start + 2000) // 50/s now, half of it counts: 25
    expect((await t.metrics.snapshot()).messagesPerSecond).toBe(25)
    t.metrics.tick(start + 4000) // quiet: 12.5
    const snapshot = await t.metrics.snapshot()
    expect(snapshot.messagesPerSecond).toBe(12.5)
    expect(snapshot.peakMessagesPerSecond).toBe(25)
  })

  it('logs one line a minute while somebody is online, and nothing when nobody is', async () => {
    const t = setup()
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const start = Date.now()
    await t.metrics.logIfDue(start + 60_000)
    expect(log).not.toHaveBeenCalled()
    await joinPlayer(t.lobby)
    await t.metrics.logIfDue(start + 90_000) // not due yet
    await t.metrics.logIfDue(start + 120_000)
    expect(log).toHaveBeenCalledTimes(1)
    expect(log.mock.calls[0]?.[0]).toMatch(/race online=1\/200 races=0\/50 sockets=0 msgPerSec=0/)
  })
})
