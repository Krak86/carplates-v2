import { randomBytes } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import {
  RACE_MAX_SPEED,
  RACE_MAX_X,
  RACE_UNITS_PER_KM,
  type RaceHit,
  type RaceResult,
  type RaceState
} from '@carplates/shared'
import { LobbyService } from './lobby.service.js'
import type { RaceStore } from './race.store.js'
import {
  RACE_LIMITS,
  RACE_RNG,
  RACE_STORE,
  publicPlayer,
  type CarTrack,
  type Failure,
  type Outbound,
  type RaceLimitsValue,
  type RaceRng,
  type RoomRecord
} from './race.types.js'

export type CreateRoomResult = { ok: true; room: RoomRecord; out: Outbound[] } | Failure
/** What a race message did: messages to send, and an error code when it was refused. */
export type RoomOutcome = { out: Outbound[]; error?: Failure['error'] }

/** Speed is checked against the engine's top speed plus this margin (the car never exceeds it, so this only catches fakes). */
const SPEED_MARGIN = 1.1
const HIT_ID_MEMORY = 32
/** World units per second (0.5 km/h on the HUD) above which a car counts as moving. */
const MOVING_SPEED = 50

/**
 * Races: one room per accepted challenge. The server does not run the physics: it hands out the seed and the start time, relays
 * the two cars' states and bumps, checks that they are plausible, and decides the finish order with its own clock.
 */
@Injectable()
export class RoomService {
  constructor(
    @Inject(RACE_STORE) private readonly store: RaceStore,
    @Inject(RACE_LIMITS) private readonly limits: RaceLimitsValue,
    @Inject(LobbyService) private readonly lobby: LobbyService,
    @Inject(RACE_RNG) private readonly rng: RaceRng
  ) {}

  async count(): Promise<number> {
    return (await this.store.listRooms()).length
  }

  /** Both players start together: they get the shared seed, the green-light time and each other's card. */
  async create(a: string, b: string): Promise<CreateRoomResult> {
    if ((await this.count()) >= this.limits.roomsMax) return { ok: false, error: 'rooms-full' }
    const [first, second] = [await this.lobby.get(a), await this.lobby.get(b)]
    if (!first || !second) return { ok: false, error: 'unknown-player' }
    const now = Date.now()
    const room: RoomRecord = {
      id: randomBytes(6).toString('hex'),
      seed: Math.floor(this.rng() * 4294967296),
      startAt: now + this.limits.startDelayMs,
      createdAt: now,
      players: [a, b],
      cars: { [a]: this.newTrack(), [b]: this.newTrack() },
      lastSeenAt: { [a]: now, [b]: now }
    }
    await this.store.putRoom(room)
    const out: Outbound[] = [
      ...(await this.lobby.setStatus(a, 'racing', room.id)),
      ...(await this.lobby.setStatus(b, 'racing', room.id))
    ]
    const [pa, pb] = [(await this.lobby.get(a))!, (await this.lobby.get(b))!]
    out.push(
      {
        to: a,
        msg: {
          t: 'start',
          room: room.id,
          seed: room.seed,
          startAt: room.startAt,
          now,
          finishKm: this.finishKm(),
          slot: 0,
          opponent: publicPlayer(pb)
        }
      },
      {
        to: b,
        msg: {
          t: 'start',
          room: room.id,
          seed: room.seed,
          startAt: room.startAt,
          now,
          finishKm: this.finishKm(),
          slot: 1,
          opponent: publicPlayer(pa)
        }
      }
    )
    return { ok: true, room, out }
  }

  /**
   * A player who resumed with their token during a race gets the `start` message again (same seed and green-light time), so the
   * client can rebuild the race. Nothing when they are not in a room. The opponent's last state follows from their next update.
   */
  async resend(playerId: string): Promise<Outbound[]> {
    const found = await this.roomOf(playerId)
    if (!found) return []
    const { room, other } = found
    const mine = room.cars[playerId]!
    const opponent = await this.lobby.get(other)
    if (!opponent) return []
    return [
      {
        to: playerId,
        msg: {
          t: 'start',
          room: room.id,
          seed: room.seed,
          startAt: room.startAt,
          now: Date.now(),
          finishKm: this.finishKm(),
          slot: room.players[0] === playerId ? 0 : 1,
          opponent: publicPlayer(opponent),
          ...(mine.at !== null && { resume: { z: mine.z, x: mine.x } })
        }
      }
    ]
  }

  private finishKm(): number {
    return this.limits.finishZ / RACE_UNITS_PER_KM
  }

  private newTrack(): CarTrack {
    return { z: 0, x: 0, speed: 0, at: null, lastHitAt: 0, strikes: 0, hitIds: [] }
  }

  private async roomOf(playerId: string): Promise<{ room: RoomRecord; other: string } | null> {
    const player = await this.lobby.get(playerId)
    if (!player?.roomId) return null
    const room = await this.store.getRoom(player.roomId)
    if (!room?.players.includes(playerId)) return null
    return { room, other: room.players[0] === playerId ? room.players[1] : room.players[0] }
  }

  /** Is the move from the last accepted state (or the start) physically possible? */
  private plausible(room: RoomRecord, track: CarTrack, state: RaceState, now: number): boolean {
    const max = RACE_MAX_SPEED * SPEED_MARGIN
    if (Math.abs(state.speed) > max || Math.abs(state.x) > RACE_MAX_X) return false
    const slack = (this.limits.stateSlackMs / 1000) * max
    if (track.at !== null && Math.abs(state.z - track.z) > max * ((now - track.at) / 1000) + slack) return false
    // Cumulative: the car cannot be further than full speed since the green light would allow.
    const sinceStart = Math.max(0, now - room.startAt) / 1000
    return state.z <= max * sinceStart + slack
  }

  async state(playerId: string, state: RaceState): Promise<RoomOutcome> {
    const found = await this.roomOf(playerId)
    if (!found) return { out: [], error: 'not-in-room' }
    const { room, other } = found
    const now = Date.now()
    const track = room.cars[playerId]!
    if (!this.plausible(room, track, state, now)) {
      track.strikes++
      if (track.strikes >= this.limits.strikesMax)
        return this.finishRoom(room, { winner: other, timeMs: null, reason: 'forfeit' })
      await this.store.putRoom(room)
      return { out: [], error: 'bad-message' }
    }
    Object.assign(track, { z: state.z, x: state.x, speed: state.speed, at: now })
    if (Math.abs(state.speed) > MOVING_SPEED) track.movedAt = now
    room.lastSeenAt[playerId] = now
    await this.store.putRoom(room)
    return { out: [{ to: other, msg: { t: 'opp-state', ...state, at: now } }] }
  }

  /** A contact: relayed to the opponent once per `id`, at most one per `hitGapMs`, and only when the cars really are close. */
  async hit(playerId: string, hit: RaceHit): Promise<RoomOutcome> {
    const found = await this.roomOf(playerId)
    if (!found) return { out: [], error: 'not-in-room' }
    const { room, other } = found
    const now = Date.now()
    const mine = room.cars[playerId]!
    const theirs = room.cars[other]!
    if (mine.hitIds.includes(hit.id)) return { out: [] }
    if (now - mine.lastHitAt < this.limits.hitGapMs) return { out: [], error: 'rate-limited' }
    const close =
      mine.at !== null &&
      theirs.at !== null &&
      Math.abs(mine.z - theirs.z) <= this.limits.hitCloseZ &&
      Math.abs(mine.x - theirs.x) <= this.limits.hitCloseX
    if (!close) return { out: [], error: 'bad-message' }
    mine.lastHitAt = now
    mine.hitIds = [...mine.hitIds, hit.id].slice(-HIT_ID_MEMORY)
    await this.store.putRoom(room)
    return { out: [{ to: other, msg: { t: 'opp-hit', ...hit } }] }
  }

  /** The first player to report the finish wins; the time is the server's, from the green light. */
  async finish(playerId: string): Promise<RoomOutcome> {
    const found = await this.roomOf(playerId)
    if (!found) return { out: [], error: 'not-in-room' }
    const { room } = found
    const now = Date.now()
    const track = room.cars[playerId]!
    // Distance is the plausibility-checked z (never above full speed since the start); reversing makes it smaller than the odometer.
    if (now < room.startAt || track.at === null || track.z < this.limits.finishZ * 0.9)
      return { out: [], error: 'bad-message' }
    return this.finishRoom(room, { winner: playerId, timeMs: now - room.startAt, reason: 'finish' })
  }

  async forfeit(
    playerId: string,
    reason: 'forfeit' | 'wreck' | 'disconnect' | 'idle' = 'forfeit'
  ): Promise<RoomOutcome> {
    const found = await this.roomOf(playerId)
    if (!found) return { out: [] }
    return this.finishRoom(found.room, { winner: found.other, timeMs: null, reason })
  }

  /** The player is gone (kicked, closed for good): they forfeit a race in progress. */
  async drop(playerId: string): Promise<RoomOutcome> {
    return this.forfeit(playerId, 'disconnect')
  }

  private async finishRoom(room: RoomRecord, result: RaceResult): Promise<RoomOutcome> {
    await this.store.deleteRoom(room.id)
    const out: Outbound[] = []
    for (const id of room.players) {
      if (!(await this.lobby.get(id))) continue
      out.push({ to: id, msg: { t: 'result', ...result } })
      await this.lobby.touch(id)
      out.push(...(await this.lobby.setStatus(id, 'free', null)))
    }
    return { out }
  }

  /** Run every few seconds: the 10 minute cap, a player who left, and a player silent for `raceIdleMs`. Run after the lobby sweep. */
  async sweep(): Promise<Outbound[]> {
    const now = Date.now()
    const out: Outbound[] = []
    for (const room of await this.store.listRooms()) {
      if (now - room.startAt >= this.limits.raceMaxMs) {
        out.push(...(await this.finishRoom(room, { winner: null, timeMs: null, reason: 'cap' })).out)
        continue
      }
      for (const id of room.players) {
        const other = room.players[0] === id ? room.players[1] : room.players[0]
        const present = await this.lobby.get(id)
        const silentSince = Math.max(room.lastSeenAt[id] ?? room.createdAt, room.startAt)
        // a parked car keeps sending updates, so silence alone never catches an AFK player: the car must also have moved
        const stillSince = Math.max(room.cars[id]?.movedAt ?? 0, room.startAt)
        const idle = now - silentSince >= this.limits.raceIdleMs || now - stillSince >= this.limits.raceIdleMs
        const reason = !present ? 'disconnect' : idle ? 'idle' : null
        if (reason) {
          out.push(...(await this.finishRoom(room, { winner: other, timeMs: null, reason })).out)
          break
        }
      }
    }
    return out
  }
}
