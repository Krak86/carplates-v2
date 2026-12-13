import { z } from 'zod'

/**
 * Racer multiplayer: every message between a client and the race server, plus the limits. Own file, not `schemas.ts`,
 * so adding to it does not discard users' offline caches. Plan: docs/race-multiplayer-plan.md.
 * Wire format: one JSON object per WebSocket text frame, discriminated by `t`.
 */

/** Portraits in `apps/web/src/lib/racer/assets/avatars/avatar-NN.webp` (NN = index + 1, two digits). */
export const AVATAR_COUNT = 48
/** A bigger frame closes the socket as abuse. */
export const RACE_MESSAGE_MAX_BYTES = 512
/** More messages per second from one client closes the socket. */
export const RACE_MESSAGES_PER_SECOND_MAX = 30
/** The client sends its car state this often during a race. */
export const RACE_STATE_HZ = 10
/** Cloudflare closes a silent WebSocket after 100 s. */
export const RACE_PING_SECONDS = 25
/** Engine world units per second (`MAX_SPEED` in `engine.ts`: SEGMENT_LENGTH 200 x 60 steps/s). */
export const RACE_MAX_SPEED = 12000
/** |x| of the car in road widths: the road is -1…1, the verge ends well before this. */
export const RACE_MAX_X = 3

export const RACE_STATUSES = ['free', 'challenged', 'racing'] as const
export type RaceStatus = (typeof RACE_STATUSES)[number]

/** Limits. The API reads the tunable ones from `env.ts` (step 2b); these are the defaults and what the tests use. */
export type RaceLimits = {
  /** Connected players. */
  lobbyMax: number
  /** Concurrent races. */
  roomsMax: number
  /** Connections per IP. */
  perIpMax: number
  /** New connections per IP per minute (counted by the api's throttler). */
  connectsPerMinute: number
  /** No action in the lobby for this long: "Still here?" … */
  idleMs: number
  /** … and no answer within this long: disconnected. */
  idleGraceMs: number
  /** A dropped socket may resume with its token within this long. */
  resumeMs: number
  /** The same, for a player who is in a race: a dropped connection mid-race gets longer to come back (the room stays, the other car keeps driving). */
  raceResumeMs: number
  /** 🎲 name + avatar at most once per this long. */
  rerollMs: number
  /** Time to answer a challenge. */
  challengeTtlMs: number
  /** After a decline the same challenger waits this long before challenging the same player again. */
  declineCooldownMs: number
  /** Pending incoming challenges per player; the rest are told "busy". */
  incomingMax: number
  /** Minimum gap between two accepted `hit`s of one player. */
  hitGapMs: number
  /** No state update for this long in a race: forfeit. */
  raceIdleMs: number
  /** A race lasts at most this long. */
  raceMaxMs: number
  /** From accept to the green light: the 3 s "VS" splash + the 3-2-1 countdown. */
  startDelayMs: number
  /** Cars further apart than this (world units along z, road widths along x) cannot have touched. */
  hitCloseZ: number
  hitCloseX: number
  /** Implausible state updates tolerated before a forfeit. */
  strikesMax: number
  /** Network jitter allowance when checking how far a car moved between two updates. */
  stateSlackMs: number
  /** Distance driven that counts as the finish: TEST_DRIVE_KM (10) x 360000 world units per km (HUD km/h = speed / 100). */
  finishZ: number
}

/** World units per km driven: the engine's `raceZ` and the server's `finishZ` share it. */
export const RACE_UNITS_PER_KM = 360_000

export const DEFAULT_RACE_LIMITS: RaceLimits = {
  lobbyMax: 200,
  roomsMax: 50,
  perIpMax: 3,
  connectsPerMinute: 10,
  idleMs: 3 * 60_000,
  idleGraceMs: 30_000,
  resumeMs: 5000,
  raceResumeMs: 30_000,
  rerollMs: 10_000,
  challengeTtlMs: 30_000,
  declineCooldownMs: 60_000,
  incomingMax: 3,
  hitGapMs: 500,
  raceIdleMs: 45_000,
  raceMaxMs: 10 * 60_000,
  startDelayMs: 6000,
  hitCloseZ: 2000,
  hitCloseX: 1,
  strikesMax: 5,
  stateSlackMs: 500,
  finishZ: 10 * RACE_UNITS_PER_KM
}

/** `GET /api/admin/race` and the one-minute log line: so the limits can be tuned from real numbers. */
export const raceMetricsSchema = z.object({
  /** Players in the lobby, across every api instance. */
  online: z.number().int().min(0),
  lobbyMax: z.number().int().min(0),
  /** Races running now, across every api instance. */
  activeRaces: z.number().int().min(0),
  roomsMax: z.number().int().min(0),
  /** Sockets held by this api instance. */
  connections: z.number().int().min(0),
  /** Client messages per second at this instance (smoothed over a few seconds), and the highest seen since it started. */
  messagesPerSecond: z.number().min(0),
  peakMessagesPerSecond: z.number().min(0)
})
export type RaceMetrics = z.infer<typeof raceMetricsSchema>

// ── Shared pieces ──────────────────────────────────────────────────────────────

const idSchema = z.string().min(1).max(32)
const finite = z.number()

/** A nickname = an id in `RACER_NAMES` + a number (1 = no suffix, 2 → "Turbo Lelek 2"), shown in the viewer's language. */
export const raceNameSchema = z.object({ id: z.number().int().min(0).max(999), n: z.number().int().min(1).max(999) })
export type RaceName = z.infer<typeof raceNameSchema>

/** The look of a car in the player list and on the versus screen (the web app validates the values against its own lists). */
export const raceCarSchema = z.object({ body: z.string().min(1).max(24), color: z.string().min(1).max(24) })
export type RaceCar = z.infer<typeof raceCarSchema>

export const racePlayerSchema = z.object({
  id: idSchema,
  name: raceNameSchema,
  avatar: z
    .number()
    .int()
    .min(0)
    .max(AVATAR_COUNT - 1),
  status: z.enum(RACE_STATUSES),
  car: raceCarSchema.nullable()
})
export type RacePlayer = z.infer<typeof racePlayerSchema>

export const CHALLENGE_END_REASONS = ['declined', 'expired', 'cancelled', 'unavailable'] as const
export type ChallengeEndReason = (typeof CHALLENGE_END_REASONS)[number]

export const RACE_ERROR_CODES = [
  'lobby-full',
  'ip-limit',
  'rate-limited',
  'bad-message',
  'not-joined',
  'unknown-player',
  'unknown-challenge',
  'self',
  'already-challenging',
  'busy',
  'cooldown',
  'rooms-full',
  'not-in-room',
  'resume-failed'
] as const
export type RaceErrorCode = (typeof RACE_ERROR_CODES)[number]

export const KICK_REASONS = ['idle', 'forfeit', 'abuse', 'replaced'] as const
export type KickReason = (typeof KICK_REASONS)[number]

// ── Client → server ────────────────────────────────────────────────────────────

/** A state update, 10 times a second in a race: z = distance driven this race in world units (not the wrapped road position), x = lateral (road widths), speed signed (reverse is negative). */
export const raceStateSchema = z.object({
  z: finite,
  x: finite,
  speed: finite,
  /** The sender's damage so far (the opponent's HUD shows it); an older client leaves it out. */
  bumps: z.number().int().min(0).max(999).optional()
})
export type RaceState = z.infer<typeof raceStateSchema>

/**
 * A contact with the other car. `id` is unique per contact, so the same one is never counted twice; `side` is where the
 * sender was hit/hit (-1 left, 0 straight on, 1 right); `rear` = the sender is the car behind (the one at fault).
 */
export const raceHitSchema = z.object({
  id: z.number().int().min(0).max(2_000_000_000),
  side: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  rear: z.boolean()
})
export type RaceHit = z.infer<typeof raceHitSchema>

export const clientMessageSchema = z.discriminatedUnion('t', [
  /** First message. With `resume` (the token from `welcome`) a dropped player takes their name and room back. */
  z.object({ t: z.literal('hello'), car: raceCarSchema.nullable(), resume: z.string().min(8).max(64).optional() }),
  /** 🎲: a new name and avatar together. */
  z.object({ t: z.literal('reroll') }),
  z.object({ t: z.literal('car'), car: raceCarSchema }),
  z.object({ t: z.literal('challenge'), to: idSchema }),
  /** The challenger withdraws. */
  z.object({ t: z.literal('cancel'), id: idSchema }),
  z.object({ t: z.literal('accept'), id: idSchema }),
  z.object({ t: z.literal('decline'), id: idSchema }),
  /** The answer to "Still here?" (any other message also counts as activity, `ping` does not). */
  z.object({ t: z.literal('here') }),
  z.object({ t: z.literal('ping') }),
  z.object({ t: z.literal('state'), ...raceStateSchema.shape }),
  z.object({ t: z.literal('hit'), ...raceHitSchema.shape }),
  /** The sender reached the finish line; the server uses its own clock for the time. */
  z.object({ t: z.literal('finish') }),
  /** Wreck (`wreck: true`, the car took too many bumps) or leaving a race. */
  z.object({ t: z.literal('forfeit'), wreck: z.boolean().optional() })
])
export type ClientMessage = z.infer<typeof clientMessageSchema>

// ── Server → client ────────────────────────────────────────────────────────────

export const raceResultSchema = z.object({
  /** Player id of the winner; null when nobody finished (the 10 min cap). */
  winner: idSchema.nullable(),
  /** Server time of the winner from the green light, ms. */
  timeMs: z.number().int().min(0).nullable(),
  /** Why it ended. */
  reason: z.enum(['finish', 'forfeit', 'wreck', 'disconnect', 'idle', 'cap'])
})
export type RaceResult = z.infer<typeof raceResultSchema>

export const serverMessageSchema = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('welcome'),
    you: racePlayerSchema,
    /** For `hello.resume` after a dropped socket. */
    token: z.string().min(8).max(64),
    max: z.number().int().positive()
  }),
  /** The whole lobby, once after `welcome`. */
  z.object({ t: z.literal('lobby'), players: z.array(racePlayerSchema).max(1000), max: z.number().int().positive() }),
  /** Only what changed: joined or changed players, and ids that left. */
  z.object({ t: z.literal('delta'), upsert: z.array(racePlayerSchema).max(1000), remove: z.array(idSchema).max(1000) }),
  z.object({ t: z.literal('challenge'), id: idSchema, from: idSchema, expiresAt: z.number().int() }),
  /** The outgoing challenge `id` was sent (the challenger's confirmation, with its deadline). */
  z.object({ t: z.literal('challenged'), id: idSchema, to: idSchema, expiresAt: z.number().int() }),
  /** A challenge ended without a race. */
  z.object({ t: z.literal('challenge-end'), id: idSchema, reason: z.enum(CHALLENGE_END_REASONS) }),
  /** The race: shared `seed`, green light at `startAt` (server clock, epoch ms). */
  z.object({
    t: z.literal('start'),
    room: idSchema,
    seed: z.number().int().min(0).max(4294967295),
    startAt: z.number().int(),
    /** Server time (epoch ms) when this message was sent: the client's clock offset, so the countdown does not trust the device clock. Optional for an older server. */
    now: z.number().int().optional(),
    /** The finish distance in km (the server's `finishZ`); absent = TEST_DRIVE_KM. Only a test server shortens it (`RACE_FINISH_KM`). */
    finishKm: z.number().min(0.01).max(10).optional(),
    /** 0 or 1: P1 / P2 frame. */
    slot: z.union([z.literal(0), z.literal(1)]),
    opponent: racePlayerSchema,
    /** Only on a resent `start` (a resume): where the server last saw this player's car, so a reloaded client continues from there, not from the line. */
    resume: z.object({ z: z.number(), x: z.number() }).optional()
  }),
  z.object({ t: z.literal('opp-state'), ...raceStateSchema.shape, at: z.number().int() }),
  z.object({ t: z.literal('opp-hit'), ...raceHitSchema.shape }),
  z.object({ t: z.literal('result'), ...raceResultSchema.shape }),
  /** "Still here?"; disconnected at `kickAt` unless the client answers `here`. */
  z.object({ t: z.literal('idle'), kickAt: z.number().int() }),
  z.object({ t: z.literal('kick'), reason: z.enum(KICK_REASONS) }),
  z.object({ t: z.literal('pong') }),
  z.object({ t: z.literal('error'), code: z.enum(RACE_ERROR_CODES) })
])
export type ServerMessage = z.infer<typeof serverMessageSchema>

/** Parse one client frame: a size cap, JSON, then the schema. `null` = drop it (the gateway answers `bad-message`). */
export function parseClientMessage(raw: string): ClientMessage | null {
  if (raw.length > RACE_MESSAGE_MAX_BYTES || new TextEncoder().encode(raw).length > RACE_MESSAGE_MAX_BYTES) return null
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return null
  }
  const parsed = clientMessageSchema.safeParse(json)
  return parsed.success ? parsed.data : null
}

/** "Turbo Lelek" / "Turbo Lelek 2". */
export const formatRaceName = (text: string, n: number): string => (n > 1 ? `${text} ${n}` : text)
