import { DEFAULT_RACE_LIMITS, RACE_UNITS_PER_KM, type RaceLimits } from '@carplates/shared'

import type { Env } from '../env.js'

/** The limits of the racer lobby: `RACE_*` from `env.ts` over `DEFAULT_RACE_LIMITS`. Seconds in the env, ms inside. */
export const raceLimitsFromEnv = (env: Env): RaceLimits => {
  const ms = (seconds: number | undefined, fallback: number): number =>
    seconds === undefined ? fallback : seconds * 1000
  const d = DEFAULT_RACE_LIMITS
  return {
    ...d,
    lobbyMax: env.RACE_LOBBY_MAX ?? d.lobbyMax,
    roomsMax: env.RACE_ROOMS_MAX ?? d.roomsMax,
    perIpMax: env.RACE_PER_IP_MAX ?? d.perIpMax,
    connectsPerMinute: env.RACE_CONNECTS_PER_MINUTE ?? d.connectsPerMinute,
    idleMs: ms(env.RACE_IDLE_SECONDS, d.idleMs),
    idleGraceMs: ms(env.RACE_IDLE_GRACE_SECONDS, d.idleGraceMs),
    raceIdleMs: ms(env.RACE_RACE_IDLE_SECONDS, d.raceIdleMs),
    raceMaxMs: ms(env.RACE_RACE_MAX_SECONDS, d.raceMaxMs),
    challengeTtlMs: ms(env.RACE_CHALLENGE_SECONDS, d.challengeTtlMs),
    declineCooldownMs: ms(env.RACE_DECLINE_COOLDOWN_SECONDS, d.declineCooldownMs),
    incomingMax: env.RACE_INCOMING_MAX ?? d.incomingMax,
    finishZ: env.RACE_FINISH_KM === undefined ? d.finishZ : Math.round(env.RACE_FINISH_KM * RACE_UNITS_PER_KM),
    rerollMs: ms(env.RACE_REROLL_SECONDS, d.rerollMs)
  }
}
