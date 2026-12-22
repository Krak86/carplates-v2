import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RacerConfig, RacerHud } from './config'
import type { MatchLink, MatchOptions, Racer } from './engine'

/** A 80 x 40 px "sprite" is 0.3 road widths wide (SPRITE_SCALE), the size of a car. */
const sprite = () => ({ img: document.createElement('canvas'), w: 80, h: 40 })

vi.mock(
  import('./sprites'),
  () =>
    ({
      BACKDROP_W: 2048,
      BACKDROP_H: 512,
      makeBackdrop: () => ({ sky: {}, hills: {}, trees: {} }),
      makePlayerSprites: () => ({ straight: sprite(), left: sprite(), right: sprite() }),
      makeAtlas: () => ({
        player: { straight: sprite(), left: sprite(), right: sprite() },
        cars: [sprite()],
        plants: [sprite()],
        poplar: sprite(),
        pine: sprite(),
        oak: sprite(),
        post: sprite(),
        billboards: Array.from({ length: 6 }, sprite)
      })
    }) as never
)
vi.mock(
  import('./music'),
  () => ({ createMusic: () => ({ setEnabled: () => undefined, destroy: () => undefined }) }) as never
)
vi.mock(
  import('./sound'),
  () =>
    ({
      createSound: () => ({
        setEnabled: () => undefined,
        setHorn: () => undefined,
        setSiren: () => undefined,
        crash: () => undefined,
        lap: () => undefined,
        update: () => undefined,
        destroy: () => undefined
      })
    }) as never
)
// a 30 m "race": the first straight, so the finish is reached before any curve or traffic (the real 10 km is the server's finishZ)
vi.mock(
  import('./config'),
  async importOriginal =>
    ({
      ...(await importOriginal<typeof import('./config')>()),
      TEST_DRIVE_KM: 0.03
    }) as never
)
vi.mock(import('./backdrop-assets'), () => ({ preloadBackdrop: async () => undefined }) as never)
vi.mock(import('./flag-assets'), () => ({ preloadRegionFlag: async () => undefined, regionFlagImage: () => null }))
vi.mock(import('./vehicle-assets'), () => ({ preloadBrandLogo: async () => undefined }))

const { createRacer } = await import('./engine')

const CONFIG: RacerConfig = {
  color: '#c4161c',
  body: 'sedan',
  scenery: 'day',
  backdrop: 'carpathians',
  lanes: 3,
  traffic: 'few',
  quality: 'low',
  plate: 'AA0000AA',
  region: 'Київ',
  brand: null,
  auto: false,
  view: 'behind'
} as RacerConfig

const ctx = new Proxy({}, { get: () => () => ({ addColorStop: () => undefined }), set: () => true })
const canvas = { getContext: () => ctx, width: 0, height: 0 } as unknown as HTMLCanvasElement

let racer: Racer
let hud: RacerHud
const link = { state: vi.fn(), hit: vi.fn(), finish: vi.fn(), forfeit: vi.fn() } satisfies MatchLink

/** Starts a race with the green light `inMs` from now; the opponent is on the other side of the grid. */
function startMatch(inMs: number, slot: 0 | 1 = 0, finishKm?: number): void {
  const match: MatchOptions = {
    slot,
    link,
    opponent: { body: 'sedan', color: '#1d4e9e' },
    greenAt: Date.now() + inMs,
    finishKm
  }
  racer.setMatch(4242, match)
}

const run = (ms: number): void => void vi.advanceTimersByTime(ms)

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout']
  })
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
  Object.values(link).forEach(fn => fn.mockClear())
  racer = createRacer(canvas, CONFIG, h => (hud = h))
})
afterEach(() => {
  racer.destroy()
  vi.useRealTimers()
})

describe('racer match: the line, the state stream and the finish', () => {
  it('holds the car at the line until the green light, then lets it go', () => {
    startMatch(3000)
    racer.setInput({ faster: true })
    run(2500)
    expect(hud.speed).toBe(0)
    run(1500)
    expect(hud.speed).toBeGreaterThan(0)
  })

  it('sends the state ten times a second with the distance driven this race', () => {
    startMatch(0)
    racer.setInput({ faster: true })
    run(2000)
    const calls = link.state.mock.calls.map(c => c[0] as { z: number; x: number; speed: number })
    expect(calls.length).toBeGreaterThanOrEqual(18)
    expect(calls.length).toBeLessThanOrEqual(22)
    expect(calls.at(-1)!.z).toBeGreaterThan(calls[0]!.z)
    expect(calls.at(-1)!.speed).toBeGreaterThan(0)
    expect(Math.abs(calls[0]!.x)).toBeCloseTo(0.35, 1) // the grid: slot 0 starts left of the middle, x is in road widths
  })

  it('a rematch (setMatch again) starts from the line, repaired', () => {
    startMatch(0)
    racer.setInput({ faster: true })
    run(3000)
    expect(hud.speed).toBeGreaterThan(0)
    racer.setInput({ faster: false })
    startMatch(5000)
    run(300)
    expect(hud.speed).toBe(0)
    expect(hud.bumps).toBe(0)
    expect(link.state.mock.calls.at(-1)![0].z).toBe(0)
  })

  it('endMatch stops the car and the stream, and a race is not restarted with R', () => {
    startMatch(0)
    racer.setInput({ faster: true })
    run(2000)
    racer.endMatch()
    const sent = link.state.mock.calls.length
    run(3000)
    expect(link.state.mock.calls.length).toBe(sent)
    expect(link.finish).not.toHaveBeenCalled()
    expect(hud.speed).toBe(0)
    racer.restart()
    expect(hud.finished).toBe(true) // still over
  })
})

describe('racer match: bumping the opponent', () => {
  /** The opponent stands still in our lane, 150 units into the segment 4000 units ahead (a segment is 200 units); we drive into it. */
  function ramFromBehind(): void {
    startMatch(0)
    racer.oppState({ z: 4150, x: -0.35, speed: 0 }, Date.now()) // our side of the grid is x = -0.35
    racer.setInput({ faster: true })
    run(2500)
  }

  it('the car behind is at fault: it loses speed, counts a bump and reports a rear hit once', () => {
    ramFromBehind()
    const rear = link.hit.mock.calls.map(c => c[0]).filter(h => h.rear)
    expect(rear.length).toBeGreaterThanOrEqual(1)
    expect(rear[0]).toMatchObject({ id: 1, rear: true })
    expect(new Set(link.hit.mock.calls.map(c => c[0].id)).size).toBe(link.hit.mock.calls.length) // unique ids
    expect(hud.bumps).toBeGreaterThanOrEqual(1)
  })

  it('trailing the opponent without touching it costs nothing: no bump, no hit, no forfeit', () => {
    startMatch(0)
    racer.setInput({ faster: true })
    // the opponent crawls in our lane about 3000 units (8 m) ahead of us all the time; we are faster, and the old code bumped us every 0.7 s
    for (let ms = 0; ms < 12_000; ms += 100) {
      run(100)
      const z = (link.state.mock.calls.at(-1)?.[0].z as number | undefined) ?? 0
      racer.oppState({ z: z + 3000, x: -0.35, speed: 0 }, Date.now())
    }
    expect(hud.bumps).toBe(0)
    expect(link.hit).not.toHaveBeenCalled()
    expect(link.forfeit).not.toHaveBeenCalled()
    expect(hud.wrecked).toBe(false)
  })

  it('the car behind does not bump while the opponent is still far ahead, only when it arrives', () => {
    startMatch(0)
    racer.oppState({ z: 4150, x: -0.35, speed: 0 }, Date.now())
    racer.setInput({ faster: true })
    run(500)
    expect(hud.bumps).toBe(0)
    run(2000)
    expect(hud.bumps).toBeGreaterThanOrEqual(1)
  })

  it('side by side at the same speed is a contact for both, even when the screens disagree by a few metres', () => {
    startMatch(0)
    // the opponent is 80 units ahead in our lane, same speed: the old 40 unit band called this "they are ahead and not slower" and ignored it,
    // while their own screen called it "we are behind" - a contact nobody reported
    racer.oppState({ z: 80, x: -0.35, speed: 0 }, Date.now())
    run(800)
    expect(link.hit).toHaveBeenCalledWith(expect.objectContaining({ rear: false }))
    expect(hud.bumps).toBe(1)
  })

  it('a side contact is found wherever the opponent stands in the band, also when it is in the next road segment', () => {
    for (let gap = -90; gap <= 90; gap += 15) {
      link.hit.mockClear()
      startMatch(0)
      racer.oppState({ z: gap, x: -0.35, speed: 0 }, Date.now())
      run(800) // the opponent slides over from its own side of the grid first
      expect(link.hit, `gap ${gap}`).toHaveBeenCalledWith(expect.objectContaining({ rear: false }))
    }
  })

  /**
   * The opponent drives exactly like us (a twin, same lane, both flooring it), and its states reach us `delayMs` after they were true.
   * Returns the side contacts we reported.
   */
  function twinOnSlowLink(delayMs: number): number {
    startMatch(0)
    racer.setInput({ faster: true })
    const queue: { due: number; state: { z: number; x: number; speed: number }; at: number }[] = []
    let seen = 0
    const t0 = Date.now()
    for (let ms = 0; ms < 4000; ms += 20) {
      run(20)
      const samples = link.state.mock.calls.slice(seen)
      seen += samples.length
      for (const [s] of samples) queue.push({ due: Date.now() + delayMs, state: { ...s, x: -0.35 }, at: Date.now() })
      while (queue[0] && queue[0].due <= Date.now()) {
        const m = queue.shift()!
        racer.oppState(m.state, m.at)
      }
    }
    expect(Date.now() - t0).toBe(4000)
    return link.hit.mock.calls.filter(c => !c[0].rear).length
  }

  it('side by side while both accelerate: a contact is found with fresh and with 250 ms old opponent states', () => {
    expect(twinOnSlowLink(0)).toBeGreaterThanOrEqual(1)
  })

  it('...and the same on a slow link (the opponent state is 250 ms old when it arrives)', () => {
    expect(twinOnSlowLink(250)).toBeGreaterThanOrEqual(1)
  })

  it('a car in front is not at fault: an opponent hit from behind wobbles it but adds no bump, and repeats are ignored', () => {
    startMatch(0)
    const before = hud.bumps
    racer.oppHit({ id: 9, side: 1, rear: true })
    racer.oppHit({ id: 9, side: 1, rear: true })
    run(100)
    expect(hud.bumps).toBe(before)
    expect(link.hit).not.toHaveBeenCalled() // never echoed back
  })

  it('a side contact from the opponent counts for us too, once per id', () => {
    startMatch(0)
    run(50)
    racer.oppState({ z: 0, x: 0.2, speed: 0 }, Date.now()) // close, but not touching
    run(400)
    racer.oppHit({ id: 5, side: -1, rear: false })
    racer.oppHit({ id: 5, side: -1, rear: false })
    run(100)
    expect(hud.bumps).toBe(1)
    run(1000) // the cooldown is over: a new contact (new id) counts again
    racer.oppHit({ id: 6, side: -1, rear: false })
    run(100)
    expect(hud.bumps).toBe(2)
    expect(link.hit).not.toHaveBeenCalled()
  })

  it('a contact the opponent reports while it is far away on our screen is ignored (no phantom bump)', () => {
    startMatch(0)
    run(50)
    racer.oppState({ z: 40_000, x: 0.35, speed: 0 }, Date.now()) // 100+ m ahead
    racer.oppHit({ id: 1, side: -1, rear: false })
    run(100)
    expect(hud.bumps).toBe(0)
  })

  it('a contact reported while the opponent is a few car lengths away on our screen is ignored too', () => {
    startMatch(0)
    racer.oppState({ z: 800, x: -0.35, speed: 0 }, Date.now())
    run(400)
    racer.oppHit({ id: 1, side: -1, rear: false })
    run(100)
    expect(hud.bumps).toBe(0)
  })

  it('shows the damage the opponent reports, and sends ours', () => {
    startMatch(0)
    run(50)
    expect(hud.oppBumps).toBe(0)
    racer.oppState({ z: 0, x: 0.35, speed: 0, bumps: 4 }, Date.now())
    run(150)
    expect(hud.oppBumps).toBe(4)
    expect(link.state.mock.calls.at(-1)![0]).toMatchObject({ bumps: 0 })
  })

  it('an opponent behind us never costs us a bump on our own screen', () => {
    startMatch(0)
    racer.setInput({ faster: true })
    run(2000)
    // they are on our tail at the same lane, a little slower: it is their hit to report, not ours
    const z = link.state.mock.calls.at(-1)![0].z as number
    racer.oppState({ z: z - 300, x: -0.35, speed: 100 }, Date.now())
    run(500)
    expect(link.hit.mock.calls.filter(c => c[0].rear)).toHaveLength(0)
  })

  it('shows the gap to the opponent in metres', () => {
    startMatch(0)
    racer.oppState({ z: 36_000, x: 0.35, speed: 0 }, Date.now()) // 36 000 units = 100 m ahead
    run(500)
    expect(hud.gap).toBeLessThan(-90)
    expect(hud.gap).toBeGreaterThan(-110)
  })
})

describe('racer match: manual driving', () => {
  it('auto drive is off in a race and comes back for a solo drive', () => {
    racer.destroy()
    racer = createRacer(canvas, { ...CONFIG, auto: true }, h => (hud = h))
    startMatch(0)
    run(2000)
    expect(hud.speed).toBe(0) // no cruise control: nobody holds the pedal
    expect(hud.level).toBeNull()
    racer.setMatch(null)
    run(2000)
    expect(hud.speed).toBeGreaterThan(0)
    expect(hud.level).not.toBeNull()
  })
})

describe('racer match: wreck and finish', () => {
  it('a wreck forfeits the race once', () => {
    startMatch(0)
    racer.oppState({ z: 0, x: 0.1, speed: 0 }, Date.now())
    run(400)
    for (let i = 1; i <= 25; i++) {
      racer.oppHit({ id: i, side: i % 2 ? -1 : 1, rear: false }) // alternating sides: the shoves cancel out // 20 side contacts wreck the car
      run(800)
    }
    expect(hud.wrecked).toBe(true)
    expect(link.forfeit).toHaveBeenCalledTimes(1)
    expect(link.finish).not.toHaveBeenCalled()
  })

  it('reports the finish once, with a last state before it', () => {
    startMatch(0)
    racer.setInput({ faster: true })
    run(8000)
    expect(hud.wrecked).toBe(false)
    expect(hud.finished).toBe(true)
    expect(link.finish).toHaveBeenCalledTimes(1)
    expect(link.forfeit).not.toHaveBeenCalled()
    const last = link.state.mock.calls.at(-1)![0] as { z: number }
    expect(last.z).toBeGreaterThanOrEqual(0.03 * 360_000)
  })

  it('finishes at the distance the server set (finishKm), not at TEST_DRIVE_KM', () => {
    startMatch(0, 0, 0.01)
    racer.setInput({ faster: true })
    run(4000)
    expect(hud.finished).toBe(true)
    const last = link.state.mock.calls.at(-1)![0] as { z: number }
    expect(last.z).toBeGreaterThanOrEqual(0.01 * 360_000)
    expect(last.z).toBeLessThan(0.03 * 360_000)
  })
})
