import { describe, expect, it } from 'vitest'
import { DEFAULT_RACE_LIMITS } from '@carplates/shared'

import type { Env } from '../env.js'

import { raceLimitsFromEnv } from './race.config.js'

const env = (values: Partial<Env>): Env => values as Env

describe('raceLimitsFromEnv', () => {
  it('is the shared default when nothing is set', () => {
    expect(raceLimitsFromEnv(env({}))).toEqual(DEFAULT_RACE_LIMITS)
  })

  it('RACE_FINISH_KM sets the finish distance in world units', () => {
    expect(raceLimitsFromEnv(env({ RACE_FINISH_KM: 0.1 })).finishZ).toBe(36_000)
  })

  it('takes counts as they are and seconds as milliseconds', () => {
    const limits = raceLimitsFromEnv(
      env({
        RACE_LOBBY_MAX: 500,
        RACE_ROOMS_MAX: 120,
        RACE_PER_IP_MAX: 5,
        RACE_CONNECTS_PER_MINUTE: 20,
        RACE_IDLE_SECONDS: 60,
        RACE_RACE_MAX_SECONDS: 300,
        RACE_DECLINE_COOLDOWN_SECONDS: 0
      })
    )
    expect(limits).toMatchObject({
      lobbyMax: 500,
      roomsMax: 120,
      perIpMax: 5,
      connectsPerMinute: 20,
      idleMs: 60_000,
      raceMaxMs: 300_000,
      declineCooldownMs: 0,
      idleGraceMs: DEFAULT_RACE_LIMITS.idleGraceMs
    })
  })
})
