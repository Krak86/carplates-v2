import { CAR_BODIES, TOP_SPEED_KMH } from '@/lib/racer/config'

import { createRng, type Rng } from './rng'

/** Practice opponents: how well the bot drives. */
export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const
export type BotLevel = (typeof BOT_LEVELS)[number]
export const DEFAULT_BOT_LEVEL: BotLevel = 'medium'

/** Player ids of bots start with this, so nothing mistakes one for a person on the server. */
export const BOT_ID_PREFIX = 'bot-'
export const isBotId = (id: string): boolean => id.startsWith(BOT_ID_PREFIX)

type Profile = {
  /** Share of the top speed the bot holds on a clear road. */
  cruise: number
  /** Seconds between two mistakes (a traffic jam, a wobble), min and max. */
  mistakeEvery: readonly [number, number]
  /** Seconds a mistake lasts, min and max. */
  mistakeFor: readonly [number, number]
  /** Share of the cruise speed during a mistake. */
  mistakeTo: number
}

const PROFILES: Readonly<Record<BotLevel, Profile>> = {
  easy: { cruise: 0.7, mistakeEvery: [6, 14], mistakeFor: [2, 4], mistakeTo: 0.4 },
  medium: { cruise: 0.84, mistakeEvery: [10, 22], mistakeFor: [1.5, 3], mistakeTo: 0.55 },
  hard: { cruise: 0.95, mistakeEvery: [20, 40], mistakeFor: [1, 2], mistakeTo: 0.75 }
}

/** The bot drives like the sedan every match vehicle drives like (world units per second, HUD km/h x 100). */
const TOP_SPEED = TOP_SPEED_KMH.sedan * 100
const ACCEL = 2500
const BRAKE = 6000
/** The weave across the road: half-width (road units, the road is -1…1) and angular speed. */
const WEAVE_AMPLITUDE = 0.4
const WEAVE_SPEED = 0.3
/** The bot starts on the right of the grid (the engine's GRID_X) and stays on the road. */
const GRID_X = 0.35
const ROAD_LIMIT = 0.8

export type BotState = { z: number; x: number; speed: number; bumps: number; finished: boolean }

export type Bot = {
  /** Moves the bot `dt` seconds on and returns where it is. */
  step: (dt: number) => BotState
  /** The player drove into it side by side: one more bump and some speed lost, like the player's own car. */
  bump: () => void
}

/** Share of the speed a bump leaves (the engine's BUMP_SPEED_KEEP). */
const BUMP_SPEED_KEEP = 0.8
/** Share of the mistakes (clipped traffic) that count as a bump; the rest is just a slow patch. */
const MISTAKE_BUMP_CHANCE = 0.5

const between = (rng: Rng, [lo, hi]: readonly [number, number]): number => lo + rng() * (hi - lo)

/** A bot that drives `finishZ` world units: deterministic for a seed, so a test can replay a whole race. */
export function createBot(level: BotLevel, seed: number, finishZ: number): Bot {
  const profile = PROFILES[level]
  const rng = createRng(seed)
  const phase = rng() * Math.PI * 2
  const damageRng = createRng(seed ^ 0x9e3779b9) // its own stream: damage never shifts the drive of a seeded race
  let bumps = 0
  let z = 0
  let speed = 0
  let time = 0
  let mistakeIn = between(rng, profile.mistakeEvery)
  let mistakeLeft = 0
  return {
    step(dt) {
      let left = dt
      // small steps: a long gap (a throttled background tab) plays out the same as many short ones
      while (left > 0 && z < finishZ) {
        const h = Math.min(left, 0.1)
        left -= h
        time += h
        if (mistakeLeft > 0) mistakeLeft -= h
        else {
          mistakeIn -= h
          if (mistakeIn <= 0) {
            mistakeLeft = between(rng, profile.mistakeFor)
            if (damageRng() < MISTAKE_BUMP_CHANCE) bumps++
            mistakeIn = between(rng, profile.mistakeEvery)
          }
        }
        const target = TOP_SPEED * profile.cruise * (mistakeLeft > 0 ? profile.mistakeTo : 1)
        speed += Math.max(-BRAKE * h, Math.min(ACCEL * h, target - speed))
        z = Math.min(finishZ, z + speed * h)
      }
      // starts on its grid spot (the player is slot 0, so the bot is on the right) and weaves from there
      const x = GRID_X + WEAVE_AMPLITUDE * (Math.sin(time * WEAVE_SPEED + phase) - Math.sin(phase))
      return { z, x: Math.max(-ROAD_LIMIT, Math.min(ROAD_LIMIT, x)), speed, bumps, finished: z >= finishZ }
    },
    bump() {
      bumps++
      speed *= BUMP_SPEED_KEEP
    }
  }
}

/** A bot's look: any car of the list, any paint. */
export function randomBotCar(rng: Rng, colors: readonly string[]): { body: string; color: string } {
  return {
    body: CAR_BODIES[Math.floor(rng() * CAR_BODIES.length)]!,
    color: colors[Math.floor(rng() * colors.length)]!
  }
}

/** The level a bot player id stands for (`bot-hard`), null for anybody else. */
export function botLevelOf(id: string): BotLevel | null {
  return BOT_LEVELS.find(level => id === BOT_ID_PREFIX + level) ?? null
}
