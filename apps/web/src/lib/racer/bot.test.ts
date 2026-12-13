import { describe, expect, it } from 'vitest'

import { BOT_LEVELS, botLevelOf, createBot, isBotId, type BotLevel } from './bot'

const FINISH = 3_600_000

/** Seconds a bot needs for the whole distance, stepping at the 10 Hz the race hook uses. */
function raceSeconds(level: BotLevel, seed: number): number {
  const bot = createBot(level, seed, FINISH)
  let t = 0
  while (!bot.step(0.1).finished) t += 0.1
  return t
}

describe('bot', () => {
  it('is deterministic for a seed', () => {
    expect(raceSeconds('medium', 7)).toBe(raceSeconds('medium', 7))
  })

  it('finishes, and a higher level finishes sooner', () => {
    const avg = (level: BotLevel): number =>
      [1, 2, 3, 4, 5].reduce((sum, seed) => sum + raceSeconds(level, seed), 0) / 5
    expect(avg('hard')).toBeLessThan(avg('medium'))
    expect(avg('medium')).toBeLessThan(avg('easy'))
  })

  it('never drives backwards, stays on the road and starts on its grid spot', () => {
    const bot = createBot('easy', 3, FINISH)
    let z = 0
    for (let i = 0; i < 2000; i++) {
      const s = bot.step(0.1)
      expect(s.z).toBeGreaterThanOrEqual(z)
      expect(Math.abs(s.x)).toBeLessThanOrEqual(0.8)
      z = s.z
    }
    expect(createBot('hard', 9, FINISH).step(0).x).toBeCloseTo(0.35)
  })

  it('plays a long gap like many short steps', () => {
    const a = createBot('medium', 5, FINISH)
    const b = createBot('medium', 5, FINISH)
    for (let i = 0; i < 100; i++) a.step(0.1)
    expect(b.step(10).z).toBeCloseTo(a.step(0).z, 3)
  })

  it('maps ids to levels', () => {
    for (const level of BOT_LEVELS) expect(botLevelOf(`bot-${level}`)).toBe(level)
    expect(botLevelOf('abc')).toBeNull()
    expect(isBotId('bot-hard')).toBe(true)
    expect(isBotId('abc')).toBe(false)
  })
})
