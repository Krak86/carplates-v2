/*
 * Pseudo-3D road engine ported from Jake Gordon's javascript-racer (MIT, Copyright (c) 2012-2016 Jake Gordon and
 * contributors) — https://github.com/jakesgordon/javascript-racer. Physics, projection and road building follow the
 * original v4 ("final"); sprites, backdrop and music are NOT taken from it (those are OutRun-derived / licensed to that
 * project only) — scenery is drawn in ./sprites.ts, cars come from ./vehicle-assets.ts (Kenney renders).
 */
import type { RaceHit, RaceState } from '@carplates/shared'
import {
  BUMP_WRECK,
  TEST_DRIVE_KM,
  HORN_HZ,
  QUALITY_SIZE,
  SIRENS,
  THEMES,
  TOP_SPEED_KMH,
  TRAFFIC_COUNT,
  smokeLevel,
  type CameraView,
  type RacerConfig,
  type RacerHud,
  type CarBody,
  type RoadColor,
  type Theme
} from './config'
import { preloadBackdrop } from './backdrop-assets'
import { preloadRegionFlag, regionFlagImage } from './flag-assets'
import type { MapKind, MapObject, MapView } from './minimap'
import { createMusic } from './music'
import { createSound } from './sound'
import { createRng, type Rng } from './rng'
import { preloadBrandLogo } from './vehicle-assets'
import {
  BACKDROP_H,
  BACKDROP_W,
  makeAtlas,
  makeBackdrop,
  makePlayerSprites,
  type Atlas,
  type Backdrop,
  type Sprite
} from './sprites'

export { preloadBackdrop, preloadBrandLogo, preloadRegionFlag }

/** What the engine sends to the race server in a match (the hook turns each into a wire message). */
export type MatchLink = {
  /** About ten times a second: z = distance driven this race (world units), x, signed speed. */
  state: (state: RaceState) => void
  hit: (hit: RaceHit) => void
  finish: () => void
  /** `wreck`: the car took too many bumps (otherwise the player left). */
  forfeit: (wreck?: boolean) => void
}

export type MatchOptions = {
  /** 0 or 1: the side of the starting grid. */
  slot: 0 | 1
  link: MatchLink
  /** `name` tags their car on the road, so it is not mistaken for traffic. */
  opponent: { body: CarBody; color: string; name?: string }
  /** Where the server last saw our car (a reloaded client rejoining a race in progress): continue from there instead of the line. */
  resume?: { z: number; x: number }
  /** Green light, `Date.now()` ms on this device (the server's start time minus the clock offset). Before it the car is held at the line. */
  greenAt: number
  /** The finish distance in km (the server's); default `TEST_DRIVE_KM`. */
  finishKm?: number
}

export type Racer = {
  /** Applies new settings live (car, scenery, lanes, traffic, resolution) without resetting the lap. */
  setConfig: (next: RacerConfig) => void
  /** Back to the start line, lap timer cleared, the car repaired (bumps and smoke gone). After a wreck or the finish it also zeroes the km counter. */
  restart: () => void
  /**
   * A seed starts a match: the road, scenery and traffic come from it and every vehicle gets the same top speed; null returns to a normal drive. Rebuilds the road.
   * With `match` it is a race against another player: the car is held at the line until the green light, state / bumps / the finish go to `match.link`,
   * and the opponent's car is drawn from what `oppState` / `oppHit` feed in. A new call (a rematch) starts over.
   */
  setMatch: (seed: number | null, match?: MatchOptions) => void
  /** The opponent's latest state; `at` is when it was true, `Date.now()` ms on this device (the engine extrapolates from it). */
  oppState: (state: RaceState, at: number) => void
  /** The opponent hit us (or we hit each other): the front car wobbles, a side contact counts for both; one id counts once. */
  oppHit: (hit: RaceHit) => void
  /** The race is decided: the car coasts to a halt and nothing more is sent. */
  endMatch: () => void
  /** Sound is off until the viewer turns it on. */
  setSound: (on: boolean) => void
  /** Freezes the whole game (physics, drawing, engine / siren / horn / music) until switched off again; the held keys are released. */
  setPaused: (on: boolean) => void
  /** The looped background track; its own switch, independent of `setSound` (on or off as the viewer left it). */
  setMusic: (on: boolean) => void
  /** Drives the same controls as the keyboard (the on-screen buttons); omitted flags keep their state. */
  setInput: (input: Partial<RacerInput>) => void
  /** Camera height + field of view in one value: -1 low/narrow, 0 default, 1 high/wide (eased; render only). */
  setCamera: (level: number) => void
  /** The current vehicle's siren (emergency bodies only; a no-op for the rest). Independent of the sound toggle. */
  setSiren: (on: boolean) => void
  /** Read-only view of the road for the mini-map (see ./minimap.ts); stays valid across road rebuilds. */
  getMap: () => MapView
  destroy: () => void
}

export type RacerInput = { left: boolean; right: boolean; faster: boolean; slower: boolean; horn: boolean }

const BEST_KEY = 'carplates.racer.best'

const STEP = 1 / 60
const SEGMENT_LENGTH = 200
const RUMBLE_LENGTH = 3
const ROAD_WIDTH = 2000
const CAMERA_HEIGHT = 1000
const DRAW_DISTANCE = 300
const FOG_DENSITY = 5
const CENTRIFUGAL = 0.3
const FOV_DEG = 100
/** Phone-pitch camera range: low and narrow (close to the car) … high and wide (see the traffic ahead). */
const CAMERA_HEIGHT_MIN = 700
const CAMERA_HEIGHT_MAX = 2000
const FOV_MIN_DEG = 90
const FOV_MAX_DEG = 120
const CAMERA_DEPTH = 1 / Math.tan((FOV_DEG / 2) * (Math.PI / 180))
const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH
const MAX_SPEED = SEGMENT_LENGTH / STEP
const ACCEL = MAX_SPEED / 5
const BREAKING = -MAX_SPEED
const DECEL = -MAX_SPEED / 5
const OFF_ROAD_DECEL = -MAX_SPEED / 2
const OFF_ROAD_LIMIT = MAX_SPEED / 4
/** Reverse gear: ↓ at a standstill backs the car up, at a fixed top speed of 15 km/h (HUD) that no vehicle exceeds. */
const REVERSE_MAX = 1500
const REVERSE_ACCEL = MAX_SPEED / 4
/** First-person view: the camera sits this high (the default is CAMERA_HEIGHT) and the car's own sprite is replaced by a hood. */
const FIRST_PERSON_HEIGHT = 480
/** Auto mode: the cruise speed steps in HUD km/h (0 = stand still); ↑ / ↓ move one step. The vehicle's top speed caps the list. */
const CRUISE_KMH = [0, 20, 40, 60, 80, 100, 120] as const
const DEFAULT_CRUISE_KMH = 40
/** Brake lights stay on while the car is this much (game units, 100 = 1 km/h) over its cruise speed. */
const BRAKE_MARGIN = 300
/** A hit within this many seconds of the previous contact is the same bump. */
const BUMP_COOLDOWN = 0.7
/** A traffic car touches ours only when it is this close along the road (world units): a segment is 200 long, so sharing one is not contact. */
const CAR_CONTACT_Z = 60
/** A new bump keeps this share of the speed; staying inside the obstacle drags the car on (share of speed lost per second). */
const BUMP_SPEED_KEEP = 0.8
const BUMP_DRAG = 0.6
/** The bump animation: seconds it lasts, the car's tilt (rad) and hop (share of its height), the sideways shove (road half-widths / s). */
const BUMP_ANIM_SECONDS = 0.8
const BUMP_TILT = 0.09
const BUMP_HOP = 0.07
const BUMP_SHOVE = 0.9
const SKY_SPEED = 0.001
const HILL_SPEED = 0.002
const TREE_SPEED = 0.003
/** A sprite 80 logical units wide is a third of the half-road; everything scales from that. */
const SPRITE_SCALE = 0.3 / 80

const START: RoadColor = { road: 'white', grass: 'white', rumble: 'white' }
const FINISH: RoadColor = { road: 'black', grass: 'black', rumble: 'black' }

const LENGTH = { SHORT: 25, MEDIUM: 50, LONG: 100 } as const
const HILL = { NONE: 0, LOW: 20, MEDIUM: 40, HIGH: 60 } as const
const CURVE = { NONE: 0, EASY: 2, MEDIUM: 4, HARD: 6 } as const

type Point = {
  world: { y: number; z: number }
  camera: { x: number; y: number; z: number }
  screen: { x: number; y: number; w: number; scale: number }
}
type Segment = {
  index: number
  p1: Point
  p2: Point
  curve: number
  sprites: { source: Sprite; offset: number }[]
  cars: Car[]
  color: RoadColor
  looped: boolean
  fog: number
  clip: number
}
type Car = { offset: number; z: number; sprite: Sprite; speed: number; percent: number; isOpp?: true }
/** A smoke puff in canvas pixels; `age` runs 0 → 1 over its life. */
type Opponent = {
  car: Car
  /** Body colour and nickname: the tag over the car and the mini-map marker. */
  color: string
  name: string
  sprites: Atlas['player']
  /** The last state received (z = distance driven this race), and when it was true on this device. */
  z: number
  x: number
  speed: number
  /** Their damage as they last reported it. */
  bumps: number
  at: number
  /** Acceleration estimated from the last two states (units/s²): a car that floors it is not at constant speed between updates. */
  acc: number
  /** What is drawn: follows the received state, dead-reckoned between updates. */
  shownZ: number
  shownX: number
  /** The segment whose `cars` holds `car` now. */
  segment: Segment | null
}

type Puff = { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number }

/** Per smoke level (1-3): puffs per second, puff colour (rgb) and peak opacity. A wreck keeps the last level. */
const SMOKE = [
  { rate: 0, rgb: '0,0,0', alpha: 0 },
  { rate: 8, rgb: '225,225,225', alpha: 0.35 },
  { rate: 18, rgb: '110,110,110', alpha: 0.5 },
  { rate: 34, rgb: '25,25,25', alpha: 0.7 }
] as const
const MAX_PUFFS = 120
/** Match physics: every vehicle drives like this body, so the race is decided by driving, not by the car picked. */
const MATCH_BODY: CarBody = 'sedan'
/** World units per km (the HUD shows speed / 100 as km/h): the finish distance in a match. */
const UNITS_PER_KM = 360_000
/** The match state goes to the server this often (RACE_STATE_HZ in the shared race.ts). */
const STATE_INTERVAL = 1 / 10
/** Side of the starting grid: the two cars start this far left / right of the middle. */
const GRID_X = 0.35
/**
 * Two cars closer than this along the road touch side by side (both count); further apart, the one behind is at fault.
 * Half a road segment: each screen sees the other car a little off (10 Hz updates + latency), so a band of one car length let
 * two cars driving side by side at the same speed each think the other one was behind - and nobody bumped.
 */
const SIDE_Z = 100
/**
 * The furthest an opponent ahead can be and still touch our nose: the side band plus a car's contact depth.
 * Without this upper bound a faster car trailing the opponent anywhere in view (up to ~167 m) counted a bump every 0.7 s
 * without touching it, and 20 of them wrecked the car and lost the race.
 */
const REAR_Z = SIDE_Z + CAR_CONTACT_Z
/** An opponent hit counts on our side only when the opponent is this close on our own screen (world units, road widths): the latency margin. */
const HIT_CLOSE_Z = REAR_Z * 3
const HIT_CLOSE_X = 0.6
/** A stale opponent state is extrapolated for at most this long (seconds). */
const EXTRAPOLATE_MAX = 1
/** Opponent smoothing: the shown car closes this share of its error per second. */
const OPP_FOLLOW = 8
/** The shown opponent jumps (no smoothing) when this far from where the updates say (world units). */
const OPP_SNAP = 30_000
/** The shortest gap between two opponent states from which an acceleration is estimated (seconds). */
const OPP_ACC_MIN_DT = 0.05

const limit = (v: number, min: number, max: number): number => Math.max(min, Math.min(v, max))
const interpolate = (a: number, b: number, p: number): number => a + (b - a) * p
const easeIn = (a: number, b: number, p: number): number => a + (b - a) * Math.pow(p, 2)
const easeInOut = (a: number, b: number, p: number): number => a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5)
const percentRemaining = (n: number, total: number): number => (n % total) / total
const exponentialFog = (distance: number, density: number): number =>
  1 / Math.pow(Math.E, distance * distance * density)

function increase(start: number, inc: number, max: number): number {
  let result = start + inc
  while (result >= max) result -= max
  while (result < 0) result += max
  return result
}

function overlap(x1: number, w1: number, x2: number, w2: number, percent = 1): boolean {
  const half = percent / 2
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half)
}

function formatTime(dt: number): string {
  const minutes = Math.floor(dt / 60)
  const seconds = Math.floor(dt - minutes * 60)
  const tenths = Math.floor(10 * (dt - Math.floor(dt)))
  return minutes > 0 ? `${minutes}.${seconds < 10 ? '0' : ''}${seconds}.${tenths}` : `${seconds}.${tenths}`
}

function readBest(): number | null {
  try {
    const v = parseFloat(localStorage.getItem(BEST_KEY) ?? '')
    return Number.isFinite(v) ? v : null
  } catch {
    return null
  }
}

function writeBest(v: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(v))
  } catch {
    // private mode / blocked storage: the record just isn't remembered
  }
}

/** Moves `v` towards 0 by `step` without crossing it. */
function approachZero(v: number, step: number): number {
  return v > 0 ? Math.max(0, v - step) : Math.min(0, v + step)
}

function sameConfig(a: RacerConfig, b: RacerConfig): boolean {
  return (
    a.color === b.color &&
    a.body === b.body &&
    a.scenery === b.scenery &&
    a.backdrop === b.backdrop &&
    a.lanes === b.lanes &&
    a.traffic === b.traffic &&
    a.quality === b.quality &&
    a.plate === b.plate &&
    a.region === b.region &&
    a.brand === b.brand &&
    a.auto === b.auto &&
    a.view === b.view
  )
}

function newPoint(y: number, z: number): Point {
  return { world: { y, z }, camera: { x: 0, y: 0, z: 0 }, screen: { x: 0, y: 0, w: 0, scale: 0 } }
}

export function createRacer(canvas: HTMLCanvasElement, initial: RacerConfig, onHud: (hud: RacerHud) => void): Racer {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const sound = createSound()
  const music = createMusic()

  // Road, scenery and traffic draw from `rand`: Math.random normally, a seeded stream in a match (see setMatch), so both racers get the same road.
  // Smoke, bounce and sound always use Math.random.
  let matchSeed: number | null = null
  let rand: Rng = Math.random
  const randomInt = (min: number, max: number): number => Math.round(interpolate(min, max, rand()))
  const randomChoice = <T>(items: readonly T[]): T => items[randomInt(0, items.length - 1)] as T

  let cfg = initial
  let theme: Theme = THEMES[cfg.scenery]
  let atlas: Atlas = makeAtlas(
    theme,
    cfg.body,
    cfg.color,
    cfg.plate,
    cfg.brand,
    cfg.region,
    regionFlagImage(cfg.region)
  )
  let backdrop: Backdrop = makeBackdrop(theme, cfg.scenery, cfg.backdrop)
  let width = 1024
  let height = 768
  let resolution = 1.6

  let segments: Segment[] = []
  let cars: Car[] = []
  let mapObjects: MapObject[][] = [] // per segment, what the mini-map draws beside the road (built with the sprites)
  let trackLength = 0
  let skyOffset = 0
  let hillOffset = 0
  let treeOffset = 0
  let playerX = 0
  let camTarget = cfg.view === 'high' ? 1 : cfg.view === 'low' ? -1 : 0 // -1 (low, narrow, close) … 1 (high, wide): where the phone's pitch wants the camera
  let camLevel = camTarget // the eased value actually rendered
  let fpTarget = cfg.view === 'cockpit' ? 1 : 0 // 1 = first-person view
  let fpLevel = fpTarget // the eased value actually rendered (0 = chase camera)
  let camDepth = CAMERA_DEPTH // render-only: depends on the field of view
  let position = 0
  let speed = 0
  let driven = 0 // km, never reset: the HUD's session odometer
  let bumps = 0 // collisions with traffic or roadside objects, never reset (session counter like `driven`)
  let bumpCooldown = 0 // seconds of contact-free driving left before the next hit counts as a new bump
  let lastDt = 0 // the current update's step, for the drag in registerBump
  let bumpAge = BUMP_ANIM_SECONDS // seconds since the last new bump; >= BUMP_ANIM_SECONDS = no animation
  let bumpSide = 1 // which way the last bump shoves the car (-1 left, 1 right): away from what it hit
  let wrecked = false // BUMP_WRECK bumps: the car is stopped and input ignored until restart() clears it
  let finished = false // TEST_DRIVE_KM driven: same stop as a wreck, until restart() starts a new drive
  let puffs: Puff[] = []
  let puffDebt = 0 // fractional puffs carried between updates
  let carAnchor = { x: 0, y: 0, w: 0, h: 0 } // where the player's car was last drawn (canvas px), the smoke's source
  let currentLapTime = 0
  let lastLapTime: number | null = null
  let bestLap: number | null = readBest()
  let record = false
  let lastEmit = 0

  let keyLeft = false
  let keyRight = false
  let keyFaster = false
  let keySlower = false
  let keyHorn = false
  let cruise = DEFAULT_CRUISE_KMH // auto mode: the chosen cruise speed, km/h
  let braking = false // brake lights on

  // Match (race against another player), see setMatch
  let link: MatchLink | null = null
  let opp: Opponent | null = null
  let raceZ = 0 // distance driven this race in world units (signed: reversing takes it back), what the server calls z
  let finishKm = TEST_DRIVE_KM // the distance that ends the drive: the server's in a match
  let greenAt = 0 // Date.now() ms; the car is held until then
  let stateAcc = 0
  let hitSeq = 0
  let seenHits = new Set<number>()
  let stateFinal = false
  let finishSent = false
  let forfeitSent = false

  let raf = 0
  let destroyed = false
  let paused = false

  /** Auto drive (cruise control) is off in a match: a race is driven by hand. The setting itself is kept for the next solo drive. */
  const autoDrive = (): boolean => cfg.auto && matchSeed === null
  const seg = (i: number): Segment => segments[i] as Segment
  const findSegment = (z: number): Segment => seg(Math.floor(z / SEGMENT_LENGTH) % segments.length)

  //=========================================================================
  // HUD
  //=========================================================================

  function emitHud(force = false): void {
    const now = performance.now()
    if (!force && now - lastEmit < 100) return
    lastEmit = now
    onHud({
      speed: 5 * Math.round(speed / 500),
      km: driven,
      bumps,
      wrecked,
      finished,
      lap: formatTime(currentLapTime),
      last: lastLapTime == null ? null : formatTime(lastLapTime),
      best: bestLap == null ? null : formatTime(bestLap),
      record,
      level: autoDrive() ? { current: cruiseSteps().indexOf(cruise), max: cruiseSteps().length - 1 } : null,
      gap: matchSeed !== null && opp ? Math.round((raceZ - opp.shownZ) / 360) : null, // metres, positive = ahead of the opponent
      oppBumps: matchSeed !== null && opp ? opp.bumps : null
    })
  }

  //=========================================================================
  // UPDATE
  //=========================================================================

  function updateCarOffset(car: Car, carSegment: Segment, playerSegment: Segment, playerW: number): number {
    const lookahead = 20
    const carW = car.sprite.w * SPRITE_SCALE

    // dont bother steering around other cars when out of sight of the player
    if (carSegment.index - playerSegment.index > DRAW_DISTANCE) return 0

    for (let i = 1; i < lookahead; i++) {
      const segment = seg((carSegment.index + i) % segments.length)

      if (segment === playerSegment && car.speed > speed && overlap(playerX, playerW, car.offset, carW, 1.2)) {
        const dir = playerX > 0.5 ? -1 : playerX < -0.5 ? 1 : car.offset > playerX ? 1 : -1
        return ((dir * 1) / i) * ((car.speed - speed) / MAX_SPEED)
      }

      for (const other of segment.cars) {
        const otherW = other.sprite.w * SPRITE_SCALE
        if (car.speed > other.speed && overlap(car.offset, carW, other.offset, otherW, 1.2)) {
          const dir = other.offset > 0.5 ? -1 : other.offset < -0.5 ? 1 : car.offset > other.offset ? 1 : -1
          return ((dir * 1) / i) * ((car.speed - other.speed) / MAX_SPEED)
        }
      }
    }

    // no cars ahead but ended up off road: steer back on
    if (car.offset < -0.9) return 0.1
    if (car.offset > 0.9) return -0.1
    return 0
  }

  /** Whether the gap to a car (ahead + / behind -) closed through the contact window this step: swept, so a fast frame cannot jump over a car. */
  function touchesAlongRoad(car: Car, dt: number): boolean {
    const gapNow = car.z - (position + PLAYER_Z)
    const gap = ((((gapNow + trackLength / 2) % trackLength) + trackLength) % trackLength) - trackLength / 2
    const gapBefore = gap + (speed - car.speed) * dt
    return gapBefore >= -CAR_CONTACT_Z && gap <= CAR_CONTACT_Z
  }

  function updateCars(dt: number, playerSegment: Segment, playerW: number): void {
    for (const car of cars) {
      const oldSegment = findSegment(car.z)
      car.offset += updateCarOffset(car, oldSegment, playerSegment, playerW)
      car.z = increase(car.z, dt * car.speed, trackLength)
      car.percent = percentRemaining(car.z, SEGMENT_LENGTH)
      const newSegment = findSegment(car.z)
      if (oldSegment !== newSegment) {
        oldSegment.cars.splice(oldSegment.cars.indexOf(car), 1)
        newSegment.cars.push(car)
      }
    }
  }

  /** Counts a hit once per contact: staying pressed against the obstacle keeps the cooldown running. */
  function registerBump(side: number): boolean {
    if (wrecked || finished) return false
    let counted = false
    if (bumpCooldown <= 0) {
      counted = true
      bumps++
      if (bumps >= BUMP_WRECK) wrecked = true
      bumpAge = 0
      bumpSide = side
      speed *= BUMP_SPEED_KEEP
      sound.crash()
      emitHud(true)
    } else {
      speed -= speed * BUMP_DRAG * lastDt // still inside the obstacle: plough on, slower
    }
    bumpCooldown = BUMP_COOLDOWN
    return counted
  }

  //=========================================================================
  // MATCH: the opponent's car and the messages to the server
  //=========================================================================

  const matchHeld = (): boolean => matchSeed !== null && Date.now() < greenAt

  function makeOpponent(look: MatchOptions['opponent'], slot: 0 | 1): Opponent {
    const sprites = makePlayerSprites(look.body, look.color, '', null)
    const x = slot === 0 ? GRID_X : -GRID_X // the other side of the grid
    return {
      car: { offset: x, z: 0, sprite: sprites.straight, speed: 0, percent: 0, isOpp: true },
      color: look.color,
      name: look.name ?? '',
      sprites,
      z: 0,
      x,
      speed: 0,
      bumps: 0,
      at: Date.now(),
      acc: 0,
      shownZ: 0,
      shownX: x,
      segment: null
    }
  }

  /** Puts the opponent's car on the road segment it is on (or takes it off when it is too far to be seen or touched). */
  function placeOpponent(): void {
    const o = opp
    if (!o) return
    if (o.segment) {
      const i = o.segment.cars.indexOf(o.car)
      if (i >= 0) o.segment.cars.splice(i, 1)
      o.segment = null
    }
    // beyond the draw distance nothing is seen, and a car a whole lap away must not show up on our stretch of the loop
    if (segments.length === 0 || Math.abs(o.shownZ - raceZ) >= DRAW_DISTANCE * SEGMENT_LENGTH) return
    o.car.z = increase(o.shownZ, PLAYER_Z, trackLength)
    o.car.offset = o.shownX
    o.car.speed = o.speed
    o.car.percent = percentRemaining(o.car.z, SEGMENT_LENGTH)
    o.segment = findSegment(o.car.z)
    o.segment.cars.push(o.car)
  }

  /** Where the opponent is `age` seconds after its last state, at constant acceleration (never reversing, never above MAX_SPEED). */
  function extrapolate(o: Opponent, age: number): { z: number; speed: number } {
    // the time until it would stop or reach the top speed: the acceleration holds no longer than that
    let until = age
    if (o.acc < 0) until = o.speed / -o.acc
    else if (o.acc > 0) until = (MAX_SPEED - o.speed) / o.acc
    const t = Math.max(0, Math.min(age, until))
    const speed = o.speed + o.acc * t
    return { z: o.z + o.speed * t + 0.5 * o.acc * t * t + speed * (age - t), speed }
  }

  /** Between two updates the car keeps going at its last speed (dead reckoning) and closes the gap to the extrapolated state smoothly. */
  function updateOpponent(dt: number): void {
    const o = opp
    if (!o) return
    const age = Math.min(EXTRAPOLATE_MAX, Math.max(0, (Date.now() - o.at) / 1000))
    const { z: target, speed: now } = extrapolate(o, age)
    o.shownZ += now * dt
    const error = target - o.shownZ
    o.shownZ = Math.abs(error) > OPP_SNAP ? target : o.shownZ + error * Math.min(1, dt * OPP_FOLLOW)
    const before = o.shownX
    o.shownX += (o.x - o.shownX) * Math.min(1, dt * 10)
    const steer = o.shownX - before
    o.car.sprite = steer < -0.002 ? o.sprites.left : steer > 0.002 ? o.sprites.right : o.sprites.straight
    placeOpponent()
  }

  /** We touched the opponent's car: the one behind is at fault (loses speed, counts), side by side counts for both. */
  function touchOpponent(o: Opponent, playerW: number, dt: number): void {
    const carW = o.car.sprite.w * SPRITE_SCALE
    if (!overlap(playerX, playerW, o.car.offset, carW, 0.8)) return
    const gap = o.shownZ - raceZ // positive: they are ahead of us
    const gapBefore = gap + (speed - o.speed) * dt // the gap at the start of this step: swept, so a fast frame cannot jump over the car
    if (gap > REAR_Z || gapBefore < -SIDE_Z) return // not close enough yet (or already past)
    const rear = gap > SIDE_Z || gapBefore > REAR_Z // we came from behind
    if (gap < -SIDE_Z || (rear && speed <= o.speed)) return // they are behind us: their own game counts it
    const side = playerX < o.car.offset ? -1 : 1
    if (registerBump(side)) link?.hit({ id: ++hitSeq, side, rear })
  }

  /** Called every step in a match: moves the opponent, sends our state ten times a second, and the finish or the wreck once. */
  function matchTick(dt: number): void {
    if (matchSeed === null || !link) return
    updateOpponent(dt)
    stateAcc += dt
    if (stateAcc >= STATE_INTERVAL - 1e-6 && !stateFinal) {
      stateAcc = Math.min(stateAcc - STATE_INTERVAL, STATE_INTERVAL) // 60 steps a second do not divide into 10 sends: keep the remainder
      link.state({ z: raceZ, x: playerX, speed, bumps })
      stateFinal = finished || wrecked // one last update, then silence
    }
    if (wrecked && !forfeitSent) {
      forfeitSent = true
      link.forfeit(true)
    } else if (finished && !wrecked && !finishSent) {
      finishSent = true
      link.state({ z: raceZ, x: playerX, speed, bumps })
      link.finish()
    }
  }

  /** Spawns puffs at the car by the current smoke level and ages the existing ones. */
  function updateSmoke(dt: number): void {
    const level = smokeLevel(bumps)
    const { rate } = SMOKE[level] as (typeof SMOKE)[number]
    puffDebt += rate * dt
    while (puffDebt >= 1 && puffs.length < MAX_PUFFS && carAnchor.w > 0) {
      puffDebt -= 1
      puffs.push({
        x: carAnchor.x + (Math.random() - 0.5) * carAnchor.w * 0.4,
        y: carAnchor.y - carAnchor.h * 0.55,
        vx: (Math.random() - 0.5) * 20 * resolution,
        vy: -(40 + Math.random() * 40) * resolution,
        r: carAnchor.w * (0.07 + Math.random() * 0.05),
        age: 0,
        life: 0.9 + Math.random() * 0.6
      })
    }
    if (rate === 0) puffDebt = 0
    for (const p of puffs) {
      p.age += dt / p.life
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.r += carAnchor.w * 0.12 * dt
    }
    puffs = puffs.filter(p => p.age < 1)
  }

  function drawSmoke(): void {
    const level = Math.max(1, smokeLevel(bumps))
    const { rgb, alpha } = SMOKE[level] as (typeof SMOKE)[number]
    for (const p of puffs) {
      ctx.fillStyle = `rgba(${rgb},${(alpha * (1 - p.age)).toFixed(3)})`
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  function update(dt: number): void {
    lastDt = dt
    bumpCooldown -= dt
    camLevel += (camTarget - camLevel) * Math.min(1, dt * 4)
    fpLevel += (fpTarget - fpLevel) * Math.min(1, dt * 6)
    updateSmoke(dt)
    const playerSegment = findSegment(position + PLAYER_Z)
    const playerW = atlas.player.straight.w * SPRITE_SCALE
    const speedPercent = Math.abs(speed) / MAX_SPEED // reversing steers and drifts like driving forward
    const dx = dt * 2 * speedPercent // at top speed, cross the road in 1 second
    const startPosition = position

    updateCars(dt, playerSegment, playerW)

    const held = matchHeld()
    position = increase(position, dt * speed, trackLength)
    if (matchSeed !== null) raceZ += dt * speed

    if (!wrecked && !finished && !held) {
      if (keyLeft) playerX -= dx
      else if (keyRight) playerX += dx
    }

    playerX -= dx * speedPercent * playerSegment.curve * CENTRIFUGAL

    const accel = ACCEL * (0.5 + 0.5 * (topSpeed() / MAX_SPEED)) * dt
    if (held) {
      speed = 0 // waiting for the green light
      braking = false
    } else if (wrecked || finished) {
      // the car coasts to a halt and stays there; the wheel and pedals no longer answer
      speed = approachZero(speed, -BREAKING * 0.5 * dt)
      braking = false
    } else if (autoDrive()) {
      // the car rolls on by itself and settles at the chosen cruise speed; ↓ / ↑ presses change that speed
      const target = Math.min(cruise * 100, topSpeed())
      if (keySlower && cruise === 0 && speed <= 0) speed = Math.max(-REVERSE_MAX, speed - REVERSE_ACCEL * dt)
      else if (speed < target) speed += accel
      else if (speed > target) speed = Math.max(target, speed + BREAKING * 0.5 * dt)
      braking = speed > target + BRAKE_MARGIN
    } else {
      if (keyFaster) speed += accel
      else if (keySlower)
        // brake to a standstill, then keep ↓ held to back up
        speed = speed > 0 ? Math.max(0, speed + BREAKING * dt) : Math.max(-REVERSE_MAX, speed - REVERSE_ACCEL * dt)
      else speed = speed > 0 ? Math.max(0, speed + DECEL * dt) : approachZero(speed, -DECEL * dt)
      braking = keySlower && speed > 0
    }

    if (playerX < -1 || playerX > 1) {
      if (speed > OFF_ROAD_LIMIT) speed += OFF_ROAD_DECEL * dt

      for (const sprite of playerSegment.sprites) {
        const spriteW = sprite.source.w * SPRITE_SCALE
        if (overlap(playerX, playerW, sprite.offset + (spriteW / 2) * (sprite.offset > 0 ? 1 : -1), spriteW)) {
          registerBump(sprite.offset > 0 ? -1 : 1) // no stopping: the car drives through, slower
          break
        }
      }
    }

    // not through the segment's car list: a car 80 units ahead can stand in the next segment and would never be checked
    if (opp?.segment) touchOpponent(opp, playerW, dt)
    for (const car of playerSegment.cars) {
      if (opp && car === opp.car) continue
      const carW = car.sprite.w * SPRITE_SCALE
      if (speed > car.speed && overlap(playerX, playerW, car.offset, carW, 0.8) && touchesAlongRoad(car, dt)) {
        registerBump(playerX < car.offset ? -1 : 1)
        break
      }
    }

    // the bump animation: a short shove sideways that dies out with the tilt and hop
    if (bumpAge < BUMP_ANIM_SECONDS) {
      bumpAge += dt
      if (!wrecked && !finished) playerX += bumpSide * BUMP_SHOVE * Math.exp(-bumpAge * 6) * dt
    }

    playerX = limit(playerX, -3, 3)
    speed = limit(speed, -REVERSE_MAX, topSpeed())
    // the HUD shows speed / 100 as km/h; backing up does not count (in a match the distance is the one the server checks)
    if (matchSeed === null) driven += ((Math.max(0, speed) / 100) * dt) / 3600
    else driven = Math.max(0, raceZ) / UNITS_PER_KM
    if (driven >= finishKm && !finished) {
      finished = true
      emitHud(true)
    }

    const travelled = (position - startPosition) / SEGMENT_LENGTH
    skyOffset = increase(skyOffset, SKY_SPEED * playerSegment.curve * travelled, 1)
    hillOffset = increase(hillOffset, HILL_SPEED * playerSegment.curve * travelled, 1)
    treeOffset = increase(treeOffset, TREE_SPEED * playerSegment.curve * travelled, 1)

    if (position > PLAYER_Z) {
      if (currentLapTime && startPosition < PLAYER_Z && speed > 0) {
        lastLapTime = currentLapTime
        currentLapTime = 0
        record = bestLap == null || lastLapTime <= bestLap
        if (record) {
          bestLap = lastLapTime
          writeBest(lastLapTime)
        }
        sound.lap()
        emitHud(true)
      } else {
        currentLapTime += dt
      }
    }

    matchTick(dt)
    sound.update(Math.abs(speed) / MAX_SPEED, playerX < -1 || playerX > 1)
    emitHud()
  }

  //=========================================================================
  // RENDER
  //=========================================================================

  function polygon(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    x4: number,
    y4: number,
    color: string
  ): void {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.lineTo(x3, y3)
    ctx.lineTo(x4, y4)
    ctx.closePath()
    ctx.fill()
  }

  function drawSegment(
    x1: number,
    y1: number,
    w1: number,
    x2: number,
    y2: number,
    w2: number,
    fog: number,
    color: RoadColor
  ): void {
    const lanes = cfg.lanes
    const r1 = w1 / Math.max(6, 2 * lanes)
    const r2 = w2 / Math.max(6, 2 * lanes)
    const l1 = w1 / Math.max(32, 8 * lanes)
    const l2 = w2 / Math.max(32, 8 * lanes)

    ctx.fillStyle = color.grass
    ctx.fillRect(0, y2, width, y1 - y2)

    polygon(x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, color.rumble)
    polygon(x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, color.rumble)
    polygon(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, color.road)

    if (color.lane) {
      const lanew1 = (w1 * 2) / lanes
      const lanew2 = (w2 * 2) / lanes
      let lanex1 = x1 - w1 + lanew1
      let lanex2 = x2 - w2 + lanew2
      for (let lane = 1; lane < lanes; lanex1 += lanew1, lanex2 += lanew2, lane++)
        polygon(lanex1 - l1 / 2, y1, lanex1 + l1 / 2, y1, lanex2 + l2 / 2, y2, lanex2 - l2 / 2, y2, color.lane)
    }

    if (fog < 1) {
      ctx.globalAlpha = 1 - fog
      ctx.fillStyle = theme.fog
      ctx.fillRect(0, y1, width, y2 - y1)
      ctx.globalAlpha = 1
    }
  }

  function drawBackground(img: HTMLCanvasElement, rotation: number, offset: number): void {
    const imageW = BACKDROP_W / 2
    const sourceX = Math.floor(BACKDROP_W * rotation)
    const sourceW = Math.min(imageW, BACKDROP_W - sourceX)
    const destW = Math.floor(width * (sourceW / imageW))

    ctx.drawImage(img, sourceX, 0, sourceW, BACKDROP_H, 0, offset, destW, height)
    if (sourceW < imageW)
      ctx.drawImage(img, 0, 0, imageW - sourceW, BACKDROP_H, destW - 1, offset, width - destW, height)
  }

  function drawSprite(
    sprite: Sprite,
    scale: number,
    destX: number,
    destY: number,
    offsetX: number,
    offsetY: number,
    clipY?: number
  ): void {
    const destW = sprite.w * scale * (width / 2) * (SPRITE_SCALE * ROAD_WIDTH)
    const destH = sprite.h * scale * (width / 2) * (SPRITE_SCALE * ROAD_WIDTH)
    const x = destX + destW * offsetX
    const y = destY + destH * offsetY
    const clipH = clipY ? Math.max(0, y + destH - clipY) : 0
    if (clipH < destH)
      ctx.drawImage(
        sprite.img,
        0,
        0,
        sprite.img.width,
        sprite.img.height - (sprite.img.height * clipH) / destH,
        x,
        y,
        destW,
        destH - clipH
      )
  }

  /** A pointer (in the car's colour) and the nickname over the other racer's car: the one real player among the traffic. */
  function drawOpponentTag(sprite: Sprite, scale: number, x: number, y: number): void {
    const h = sprite.h * scale * (width / 2) * (SPRITE_SCALE * ROAD_WIDTH)
    const size = Math.max(7 * resolution, h * 0.35)
    const top = y - h - size * 0.4
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(x, top)
    ctx.lineTo(x - size * 0.6, top - size)
    ctx.lineTo(x + size * 0.6, top - size)
    ctx.closePath()
    ctx.fillStyle = opp?.color ?? '#ffffff'
    ctx.fill()
    ctx.lineWidth = Math.max(1, size * 0.12)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    if (opp?.name && size >= 9 * resolution) {
      ctx.font = `bold ${Math.round(size * 0.85)}px sans-serif`
      ctx.textAlign = 'center'
      ctx.lineWidth = Math.max(2, size * 0.25)
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.strokeText(opp.name, x, top - size * 1.2)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(opp.name, x, top - size * 1.2)
    }
    ctx.restore()
  }

  function drawPlayer(scale: number, destX: number, destY: number, steer: number): void {
    if (fpLevel > 0.6) return // first person: no car in front of the camera, see drawHood
    const bounce = 1.5 * Math.random() * (speed / MAX_SPEED) * resolution * (Math.random() < 0.5 ? -1 : 1)
    const sprite = steer < 0 ? atlas.player.left : steer > 0 ? atlas.player.right : atlas.player.straight
    const w = sprite.w * scale * (width / 2) * (SPRITE_SCALE * ROAD_WIDTH)
    const h = sprite.h * scale * (width / 2) * (SPRITE_SCALE * ROAD_WIDTH)
    // bump: a damped wobble around the car's base, with a hop that fades out
    const k = bumpAge < BUMP_ANIM_SECONDS ? Math.exp(-bumpAge * 5) * (1 - bumpAge / BUMP_ANIM_SECONDS) : 0
    const tilt = bumpSide * BUMP_TILT * k * Math.cos(bumpAge * 22)
    const hop = -BUMP_HOP * h * k * Math.abs(Math.sin(bumpAge * 12))
    const y = destY + bounce + hop
    carAnchor = { x: destX, y, w, h }
    ctx.save()
    ctx.translate(destX, y)
    ctx.rotate(tilt)
    ctx.translate(-destX, -y)
    drawSprite(sprite, scale, destX, y, -0.5, -1)
    // brake lights glow while ↓ is held
    if (braking && sprite.brake) drawSprite({ ...sprite, img: sprite.brake }, scale, destX, y, -0.5, -1)
    ctx.restore()
  }

  function render(): void {
    // Camera rig (render only; collisions keep using PLAYER_Z): a higher, wider camera sits further behind the car,
    // so traffic ahead is no longer hidden by it. Like the camera-height / field-of-view sliders of Jake Gordon's demo.
    const chaseHeight =
      camLevel >= 0
        ? interpolate(CAMERA_HEIGHT, CAMERA_HEIGHT_MAX, camLevel)
        : interpolate(CAMERA_HEIGHT, CAMERA_HEIGHT_MIN, -camLevel)
    const cameraHeight = interpolate(chaseHeight, FIRST_PERSON_HEIGHT, fpLevel)
    const fov =
      camLevel >= 0 ? interpolate(FOV_DEG, FOV_MAX_DEG, camLevel) : interpolate(FOV_DEG, FOV_MIN_DEG, -camLevel)
    camDepth = 1 / Math.tan((fov / 2) * (Math.PI / 180))
    const renderPlayerZ = cameraHeight * camDepth
    const camPosition = increase(position, PLAYER_Z - renderPlayerZ, trackLength)
    const baseSegment = findSegment(camPosition)
    const basePercent = percentRemaining(camPosition, SEGMENT_LENGTH)
    const playerSegment = findSegment(position + PLAYER_Z)
    const playerPercent = percentRemaining(position + PLAYER_Z, SEGMENT_LENGTH)
    const playerY = interpolate(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent)
    let maxy = height

    let x = 0
    let dx = -(baseSegment.curve * basePercent)

    ctx.clearRect(0, 0, width, height)

    drawBackground(backdrop.sky, skyOffset, resolution * SKY_SPEED * playerY)
    drawBackground(backdrop.hills, hillOffset, resolution * HILL_SPEED * playerY)
    drawBackground(backdrop.trees, treeOffset, resolution * TREE_SPEED * playerY)

    for (let n = 0; n < DRAW_DISTANCE; n++) {
      const segment = seg((baseSegment.index + n) % segments.length)
      segment.looped = segment.index < baseSegment.index
      segment.fog = exponentialFog(n / DRAW_DISTANCE, FOG_DENSITY)
      segment.clip = maxy

      const camZ = camPosition - (segment.looped ? trackLength : 0)
      project(segment.p1, playerX * ROAD_WIDTH - x, playerY + cameraHeight, camZ)
      project(segment.p2, playerX * ROAD_WIDTH - x - dx, playerY + cameraHeight, camZ)

      x += dx
      dx += segment.curve

      if (
        segment.p1.camera.z <= camDepth || // behind us
        segment.p2.screen.y >= segment.p1.screen.y || // back face cull
        segment.p2.screen.y >= maxy // clipped by an already rendered hill
      )
        continue

      drawSegment(
        segment.p1.screen.x,
        segment.p1.screen.y,
        segment.p1.screen.w,
        segment.p2.screen.x,
        segment.p2.screen.y,
        segment.p2.screen.w,
        segment.fog,
        segment.color
      )
      maxy = segment.p1.screen.y
    }

    for (let n = DRAW_DISTANCE - 1; n > 0; n--) {
      const segment = seg((baseSegment.index + n) % segments.length)

      for (const car of segment.cars) {
        const scale = interpolate(segment.p1.screen.scale, segment.p2.screen.scale, car.percent)
        const sx =
          interpolate(segment.p1.screen.x, segment.p2.screen.x, car.percent) +
          scale * car.offset * ROAD_WIDTH * (width / 2)
        const sy = interpolate(segment.p1.screen.y, segment.p2.screen.y, car.percent)
        drawSprite(car.sprite, scale, sx, sy, -0.5, -1, segment.clip)
        if (opp && car === opp.car) drawOpponentTag(car.sprite, scale, sx, sy)
      }

      for (const sprite of segment.sprites) {
        const scale = segment.p1.screen.scale
        const sx = segment.p1.screen.x + scale * sprite.offset * ROAD_WIDTH * (width / 2)
        drawSprite(sprite.source, scale, sx, segment.p1.screen.y, sprite.offset < 0 ? -1 : 0, -1, segment.clip)
      }

      if (segment === playerSegment) {
        drawPlayer(
          camDepth / renderPlayerZ,
          width / 2,
          height / 2 -
            ((camDepth / renderPlayerZ) *
              interpolate(playerSegment.p1.camera.y, playerSegment.p2.camera.y, playerPercent) *
              height) /
              2,
          speed * (keyLeft && !wrecked && !finished ? -1 : keyRight && !wrecked && !finished ? 1 : 0)
        )
      }
    }

    if (fpLevel > 0.6) drawHood((fpLevel - 0.6) / 0.4)
    drawSmoke()
  }

  /** First-person view: the bonnet in the body colour, the dashboard and the roof edge, drawn over the road. */
  function drawHood(alpha: number): void {
    const w = width
    const h = height
    ctx.save()
    ctx.globalAlpha = alpha
    // roof edge and A-pillars
    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, w, h * 0.06)
    polygon(0, 0, w * 0.07, 0, w * 0.015, h * 0.55, 0, h * 0.62, '#111')
    polygon(w, 0, w * 0.93, 0, w * 0.985, h * 0.55, w, h * 0.62, '#111')
    // bonnet
    const grad = ctx.createLinearGradient(0, h * 0.8, 0, h)
    grad.addColorStop(0, cfg.color)
    grad.addColorStop(1, '#000')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(w * 0.12, h)
    ctx.quadraticCurveTo(w * 0.5, h * 0.7, w * 0.88, h)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.beginPath()
    ctx.ellipse(w * 0.5, h * 0.9, w * 0.22, h * 0.018, 0, 0, Math.PI * 2)
    ctx.fill()
    // dashboard
    ctx.fillStyle = '#0b0b0d'
    ctx.fillRect(0, h * 0.95, w, h * 0.05)
    ctx.restore()
    carAnchor = { x: w / 2, y: h * 0.86, w: w * 0.3, h: h * 0.2 } // the smoke rises from the bonnet
  }

  function project(p: Point, cameraX: number, cameraY: number, cameraZ: number): void {
    p.camera.x = 0 - cameraX
    p.camera.y = p.world.y - cameraY
    p.camera.z = p.world.z - cameraZ
    p.screen.scale = camDepth / p.camera.z
    p.screen.x = Math.round(width / 2 + p.screen.scale * p.camera.x * (width / 2))
    p.screen.y = Math.round(height / 2 - p.screen.scale * p.camera.y * (height / 2))
    p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * (width / 2))
  }

  //=========================================================================
  // ROAD
  //=========================================================================

  const lastY = (): number => (segments.length === 0 ? 0 : seg(segments.length - 1).p2.world.y)

  function addSegment(curve: number, y: number): void {
    const n = segments.length
    segments.push({
      index: n,
      p1: newPoint(lastY(), n * SEGMENT_LENGTH),
      p2: newPoint(y, (n + 1) * SEGMENT_LENGTH),
      curve,
      sprites: [],
      cars: [],
      color: Math.floor(n / RUMBLE_LENGTH) % 2 ? theme.dark : theme.light,
      looped: false,
      fog: 1,
      clip: 0
    })
  }

  function addSprite(n: number, source: Sprite, offset: number): void {
    seg(n).sprites.push({ source, offset })
  }

  function addRoad(enter: number, hold: number, leave: number, curve: number, y: number): void {
    const startY = lastY()
    const endY = startY + y * SEGMENT_LENGTH
    const total = enter + hold + leave
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total))
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total))
    for (let n = 0; n < leave; n++)
      addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total))
  }

  const addStraight = (num: number = LENGTH.MEDIUM): void => addRoad(num, num, num, 0, 0)
  const addHill = (num: number = LENGTH.MEDIUM, h: number = HILL.MEDIUM): void => addRoad(num, num, num, 0, h)
  const addCurve = (num: number = LENGTH.MEDIUM, curve: number = CURVE.MEDIUM, h: number = HILL.NONE): void =>
    addRoad(num, num, num, curve, h)

  function addLowRollingHills(num: number = LENGTH.SHORT, h: number = HILL.LOW): void {
    addRoad(num, num, num, 0, h / 2)
    addRoad(num, num, num, 0, -h)
    addRoad(num, num, num, CURVE.EASY, h)
    addRoad(num, num, num, 0, 0)
    addRoad(num, num, num, -CURVE.EASY, h / 2)
    addRoad(num, num, num, 0, 0)
  }

  function addSCurves(): void {
    const m = LENGTH.MEDIUM
    addRoad(m, m, m, -CURVE.EASY, HILL.NONE)
    addRoad(m, m, m, CURVE.MEDIUM, HILL.MEDIUM)
    addRoad(m, m, m, CURVE.EASY, -HILL.LOW)
    addRoad(m, m, m, -CURVE.EASY, HILL.MEDIUM)
    addRoad(m, m, m, -CURVE.MEDIUM, -HILL.MEDIUM)
  }

  function addBumps(): void {
    for (const y of [5, -2, -5, 8, 5, -7, 5, -2]) addRoad(10, 10, 10, 0, y)
  }

  function addDownhillToEnd(num = 200): void {
    addRoad(num, num, num, -CURVE.EASY, -lastY() / SEGMENT_LENGTH)
  }

  function resetSprites(): void {
    const { billboards, plants, poplar, pine, oak, post } = atlas

    // the first stretch: our own billboards, one per side of the start straight
    billboards.slice(0, 5).forEach((b, i) => addSprite(20 + i * 20, b, -1))
    addSprite(240, billboards[0] as Sprite, -1.2)
    addSprite(240, billboards[1] as Sprite, 1.2)
    addSprite(segments.length - 25, billboards[3] as Sprite, -1.2)
    addSprite(segments.length - 25, billboards[2] as Sprite, 1.2)

    for (let n = 10; n < 200; n += 4 + Math.floor(n / 100)) {
      addSprite(n, poplar, 1.15 + rand() * 0.5)
      addSprite(n, poplar, 1.7 + rand() * 2)
    }

    for (let n = 250; n < 1000; n += 5) {
      addSprite(n, post, 1.1)
      addSprite(n + randomInt(0, 5), oak, -1 - rand() * 2)
      addSprite(n + randomInt(0, 5), pine, -1 - rand() * 2)
    }

    for (let n = 200; n < segments.length; n += 3)
      addSprite(n, randomChoice(plants), randomChoice([1, -1]) * (2 + rand() * 5))

    for (let n = 1000; n < segments.length - 50; n += 100) {
      const side = randomChoice([1, -1])
      addSprite(n + randomInt(0, 50), randomChoice(billboards), -side)
      for (let i = 0; i < 20; i++) addSprite(n + randomInt(0, 50), randomChoice(plants), side * (1.5 + rand()))
    }
  }

  function mapKind(source: Sprite): MapKind {
    if (source === atlas.oak) return 'oak'
    if (source === atlas.pine) return 'pine'
    if (source === atlas.poplar) return 'poplar'
    if (source === atlas.post) return 'post'
    return atlas.billboards.includes(source) ? 'sign' : 'plant'
  }

  function resetMapObjects(): void {
    mapObjects = segments.map(segment => segment.sprites.map(s => ({ kind: mapKind(s.source), offset: s.offset })))
  }

  function resetCars(): void {
    cars = []
    for (let n = 0; n < TRAFFIC_COUNT[cfg.traffic]; n++) {
      const sprite = randomChoice(atlas.cars)
      const car: Car = {
        offset: rand() * randomChoice([-0.8, 0.8]),
        z: Math.floor(rand() * segments.length) * SEGMENT_LENGTH,
        sprite,
        speed: MAX_SPEED / 4 + (rand() * MAX_SPEED) / (sprite.heavy ? 4 : 2),
        percent: 0
      }
      findSegment(car.z).cars.push(car)
      cars.push(car)
    }
  }

  function resetRoad(): void {
    rand = matchSeed === null ? Math.random : createRng(matchSeed) // same seed, same road, sprites and traffic
    segments = []

    addStraight(LENGTH.SHORT)
    addLowRollingHills()
    addSCurves()
    addCurve(LENGTH.MEDIUM, CURVE.MEDIUM, HILL.LOW)
    addBumps()
    addLowRollingHills()
    addCurve(LENGTH.LONG * 2, CURVE.MEDIUM, HILL.MEDIUM)
    addStraight()
    addHill(LENGTH.MEDIUM, HILL.HIGH)
    addSCurves()
    addCurve(LENGTH.LONG, -CURVE.MEDIUM, HILL.NONE)
    addHill(LENGTH.LONG, HILL.HIGH)
    addCurve(LENGTH.LONG, CURVE.MEDIUM, -HILL.LOW)
    addBumps()
    addHill(LENGTH.LONG, -HILL.MEDIUM)
    addStraight()
    addSCurves()
    addDownhillToEnd()

    trackLength = segments.length * SEGMENT_LENGTH

    resetSprites()
    resetMapObjects()
    resetCars()

    seg(findSegment(PLAYER_Z).index + 2).color = START
    seg(findSegment(PLAYER_Z).index + 3).color = START
    for (let n = 0; n < RUMBLE_LENGTH; n++) seg(segments.length - 1 - n).color = FINISH
    if (opp) opp.segment = null // the old segments are gone
    placeOpponent()
  }

  //=========================================================================
  // LIFECYCLE
  //=========================================================================

  function applyCanvasSize(): void {
    const [w, h] = QUALITY_SIZE[cfg.quality]
    canvas.width = width = w
    canvas.height = height = h
    resolution = h / 480
  }

  /** Speed ceiling of the chosen vehicle category (in a match every vehicle gets the same one) (HUD km/h x 100), never above the engine's own MAX_SPEED. */
  function topSpeed(): number {
    return Math.min(MAX_SPEED, TOP_SPEED_KMH[matchSeed === null ? cfg.body : MATCH_BODY] * 100)
  }

  /** The cruise steps this vehicle can take: the fixed ladder up to its top speed, which is the last step. */
  function cruiseSteps(): number[] {
    const top = Math.round(topSpeed() / 100)
    return [...CRUISE_KMH.filter(k => k < top), top]
  }

  /** Chase views are a camera level (low -1, default 0, high 1); the cockpit is its own first-person blend. */
  function applyView(view: CameraView): void {
    camTarget = view === 'high' ? 1 : view === 'low' ? -1 : 0
    fpTarget = view === 'cockpit' ? 1 : 0
  }

  function rebuildLook(): void {
    theme = THEMES[cfg.scenery]
    atlas = makeAtlas(theme, cfg.body, cfg.color, cfg.plate, cfg.brand, cfg.region, regionFlagImage(cfg.region))
    backdrop = makeBackdrop(theme, cfg.scenery, cfg.backdrop)
  }

  function frame(): void {
    if (paused) {
      last = performance.now() // no catch-up when the game resumes
      if (!destroyed) raf = requestAnimationFrame(frame)
      return
    }
    // real elapsed time, fixed-step updates; a long gap (hidden tab) is capped so the car doesn't teleport
    const now = performance.now()
    const dt = Math.min(1, (now - last) / 1000)
    last = now
    acc += dt
    while (acc > STEP) {
      acc -= STEP
      update(STEP)
    }
    render()
    if (!destroyed) raf = requestAnimationFrame(frame)
  }

  /** Auto mode: each press (not a held-key repeat) moves the cruise speed one step up (+1) or down (-1). */
  function stepCruise(dir: 1 | -1): void {
    const steps = cruiseSteps()
    const i = limit(steps.indexOf(cruise) + dir, 0, steps.length - 1)
    cruise = steps[i] ?? cruise
    emitHud(true)
  }

  function handleFaster(down: boolean, repeat: boolean): void {
    keyFaster = down
    if (down && !repeat && autoDrive()) stepCruise(1)
  }

  function handleSlower(down: boolean, repeat: boolean): void {
    keySlower = down
    if (down && !repeat && autoDrive()) stepCruise(-1)
  }

  const KEY_ACTIONS: Readonly<Record<string, (down: boolean, repeat: boolean) => void>> = {
    ArrowLeft: d => (keyLeft = d),
    KeyA: d => (keyLeft = d),
    ArrowRight: d => (keyRight = d),
    KeyD: d => (keyRight = d),
    ArrowUp: handleFaster,
    KeyW: handleFaster,
    ArrowDown: handleSlower,
    KeyS: handleSlower,
    KeyH: d => handleHorn(d)
  }

  function handleHorn(down: boolean): void {
    if (down === keyHorn) return
    keyHorn = down
    sound.setHorn(down, HORN_HZ[cfg.body])
  }

  function handleKey(e: KeyboardEvent): void {
    const action = KEY_ACTIONS[e.code]
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return
    action(e.type === 'keydown', e.repeat)
    e.preventDefault() // arrows must not scroll the page behind the dialog
  }

  function handleBlur(): void {
    keyLeft = keyRight = keyFaster = keySlower = false
    handleHorn(false)
  }

  function reset(): void {
    if (wrecked || finished) {
      // a wreck or a finished drive means a brand-new test drive: the odometer starts from zero too
      wrecked = false
      finished = false
      driven = 0
    }
    // a restart always repairs the car: no bumps, no smoke
    bumps = 0
    bumpCooldown = 0
    bumpAge = BUMP_ANIM_SECONDS
    puffs = []
    puffDebt = 0
    position = 0
    raceZ = 0
    speed = 0
    cruise = DEFAULT_CRUISE_KMH
    braking = false
    playerX = 0
    currentLapTime = 0
    lastLapTime = null
    record = false
    resetRoad()
    emitHud(true)
  }

  let last = performance.now()
  let acc = 0

  const mapView: MapView = {
    track: {
      get count() {
        return segments.length
      },
      halfWidth: ROAD_WIDTH / SEGMENT_LENGTH,
      curve: i => seg(i).curve,
      objects: i => mapObjects[i] ?? [],
      cars: i => seg(i).cars
    },
    state: () => ({
      s: (position + PLAYER_Z) / SEGMENT_LENGTH,
      playerX,
      opp:
        matchSeed !== null && opp
          ? { ds: (opp.shownZ - raceZ) / SEGMENT_LENGTH, x: opp.shownX, color: opp.color }
          : null
    })
  }

  applyCanvasSize()
  reset()
  window.addEventListener('keydown', handleKey)
  window.addEventListener('keyup', handleKey)
  window.addEventListener('blur', handleBlur)
  raf = requestAnimationFrame(frame)

  return {
    setConfig(next): void {
      if (sameConfig(cfg, next)) return
      const resized = next.quality !== cfg.quality
      const backdropChanged = next.backdrop !== cfg.backdrop
      const regionChanged = next.region !== cfg.region
      const sameWorld =
        !resized &&
        next.scenery === cfg.scenery &&
        next.lanes === cfg.lanes &&
        next.traffic === cfg.traffic &&
        next.region === cfg.region // the region sits on the billboards, which live in the road
      const brandChanged = next.brand !== cfg.brand
      if (next.view !== cfg.view) applyView(next.view)
      cfg = next
      cruise = Math.min(cruise, Math.round(topSpeed() / 100)) // a slower vehicle caps the cruise speed
      if (brandChanged) {
        // the logo is fetched on demand; the car shows without it until it arrives
        const wanted = next.brand
        void preloadBrandLogo(wanted).then(() => {
          if (!destroyed && cfg.brand === wanted)
            atlas.player = makePlayerSprites(cfg.body, cfg.color, cfg.plate, wanted)
        })
      }
      if (regionChanged) {
        // the flag is fetched on demand; the boards show the name alone until it arrives
        const wanted = next.region
        void preloadRegionFlag(wanted).then(() => {
          if (!destroyed && cfg.region === wanted && regionFlagImage(wanted)) {
            // the boards are baked into the road: rebuild it (same geometry) so they show the flag
            rebuildLook()
            resetRoad()
          }
        })
      }
      if (backdropChanged) {
        // photo layers are fetched on demand; the generated ones show until they arrive
        const wanted = next.backdrop
        void preloadBackdrop(wanted).then(() => {
          if (!destroyed && cfg.backdrop === wanted) backdrop = makeBackdrop(theme, cfg.scenery, wanted)
        })
      }
      if (sameWorld) {
        // only the car changed (colour, body, plate): swap its sprites, the road, scenery and traffic stay as they are
        atlas.player = makePlayerSprites(cfg.body, cfg.color, cfg.plate, cfg.brand)
        speed = Math.min(speed, topSpeed())
        return
      }
      if (resized) applyCanvasSize()
      rebuildLook()
      // same geometry, new colours/sprites/traffic: the lap carries on from where the car is
      resetRoad()
    },
    restart(): void {
      if (matchSeed === null) reset() // a race cannot be started over
    },
    setMatch(seed, match): void {
      matchSeed = seed
      link = match?.link ?? null
      opp = match ? makeOpponent(match.opponent, match.slot) : null
      greenAt = match?.greenAt ?? 0
      finishKm = match?.finishKm ?? TEST_DRIVE_KM
      seenHits = new Set()
      hitSeq = 0
      stateAcc = 0
      stateFinal = finishSent = forfeitSent = false
      if (seed !== null && match) {
        // a fresh start at the line, on our side of the grid (also a rematch: the car is repaired, the odometer is zero)
        reset()
        playerX = match.slot === 0 ? -GRID_X : GRID_X
        if (match.resume) {
          // rejoining a race in progress: back where the server last saw the car, not at the line
          raceZ = match.resume.z
          position = increase(0, match.resume.z, trackLength)
          playerX = match.resume.x
          driven = Math.max(0, raceZ) / UNITS_PER_KM
        }
        return
      }
      speed = Math.min(speed, topSpeed())
      cruise = Math.min(cruise, Math.round(topSpeed() / 100))
      raceZ = 0
      resetRoad()
    },
    oppState(state, at): void {
      if (!opp) return
      const dtState = (at - opp.at) / 1000
      // two states closer than 50 ms (or out of order) say nothing reliable about the acceleration: keep the last estimate
      if (dtState >= OPP_ACC_MIN_DT) opp.acc = limit((state.speed - opp.speed) / dtState, -MAX_SPEED, ACCEL)
      opp.z = state.z
      opp.x = state.x
      opp.speed = state.speed
      if (state.bumps !== undefined) opp.bumps = state.bumps
      opp.at = at
    },
    oppHit(hit): void {
      if (matchSeed === null || seenHits.has(hit.id)) return
      seenHits.add(hit.id)
      // their screen saw a contact; ours must agree (latency, extrapolation) or a phantom bump lands on a clean drive
      if (!opp || Math.abs(opp.shownZ - raceZ) > HIT_CLOSE_Z || Math.abs(opp.shownX - playerX) > HIT_CLOSE_X) return
      const away = hit.side === 0 ? (playerX > 0 ? 1 : -1) : -hit.side // shoved the opposite way to the sender
      if (!hit.rear) {
        registerBump(away) // side by side: both count
      } else if (!wrecked && !finished) {
        // the car in front only wobbles and gets a push: no bump on its counter, it did nothing wrong
        bumpAge = 0
        bumpSide = away
        sound.crash()
      }
    },
    endMatch(): void {
      if (matchSeed === null || finished) return
      finished = finishSent = forfeitSent = stateFinal = true
      emitHud(true)
    },
    setSound: sound.setEnabled,
    setPaused(on): void {
      if (on === paused) return
      paused = on
      if (on) handleBlur()
      sound.setPaused(on)
      music.setPaused(on)
    },
    setMusic: music.setEnabled,
    setSiren(on): void {
      sound.setSiren(on, SIRENS[cfg.body])
    },
    setInput(input): void {
      if (input.horn !== undefined) handleHorn(input.horn)
      if (input.left !== undefined) keyLeft = input.left
      if (input.right !== undefined) keyRight = input.right
      if (input.faster !== undefined && input.faster !== keyFaster) handleFaster(input.faster, false)
      if (input.slower !== undefined && input.slower !== keySlower) handleSlower(input.slower, false)
    },
    setCamera(level): void {
      camTarget = Math.max(-1, Math.min(1, level))
    },
    getMap: () => mapView,
    destroy(): void {
      destroyed = true
      sound.destroy()
      music.destroy()
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('keyup', handleKey)
      window.removeEventListener('blur', handleBlur)
    }
  }
}
