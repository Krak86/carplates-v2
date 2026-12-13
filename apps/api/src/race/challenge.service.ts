import { randomBytes } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import { LobbyService } from './lobby.service.js'
import type { RaceStore } from './race.store.js'
import {
  RACE_LIMITS,
  RACE_STORE,
  type ChallengeRecord,
  type Failure,
  type Outbound,
  type RaceLimitsValue
} from './race.types.js'
import { RoomService } from './room.service.js'

export type ChallengeResult = { ok: true; out: Outbound[] } | Failure

/**
 * Challenges between lobby players: one outgoing per player, `challengeTtlMs` to answer, a cooldown after a decline, a cap on
 * pending incoming ones. Accepting starts a room. A player with any open challenge shows as "challenged".
 */
@Injectable()
export class ChallengeService {
  constructor(
    @Inject(RACE_STORE) private readonly store: RaceStore,
    @Inject(RACE_LIMITS) private readonly limits: RaceLimitsValue,
    @Inject(LobbyService) private readonly lobby: LobbyService,
    @Inject(RoomService) private readonly rooms: RoomService
  ) {}

  private cooldownKey = (from: string, to: string): string => `${from}:${to}`

  async create(fromId: string, toId: string): Promise<ChallengeResult> {
    if (fromId === toId) return { ok: false, error: 'self' }
    const [from, to] = [await this.lobby.get(fromId), await this.lobby.get(toId)]
    if (!from) return { ok: false, error: 'not-joined' }
    if (!to || to.offlineSince !== null) return { ok: false, error: 'unknown-player' }
    if (from.status === 'racing' || to.status === 'racing') return { ok: false, error: 'busy' }
    const open = await this.store.listChallenges()
    if (open.some(c => c.from === fromId)) return { ok: false, error: 'already-challenging' }
    const now = Date.now()
    const until = await this.store.getCooldown(this.cooldownKey(fromId, toId))
    if (until !== null && until > now) return { ok: false, error: 'cooldown' }
    if (open.filter(c => c.to === toId).length >= this.limits.incomingMax) return { ok: false, error: 'busy' }
    const challenge: ChallengeRecord = {
      id: randomBytes(6).toString('hex'),
      from: fromId,
      to: toId,
      createdAt: now,
      expiresAt: now + this.limits.challengeTtlMs
    }
    await this.store.putChallenge(challenge)
    await this.lobby.touch(fromId)
    const out: Outbound[] = [
      { to: toId, msg: { t: 'challenge', id: challenge.id, from: fromId, expiresAt: challenge.expiresAt } },
      { to: fromId, msg: { t: 'challenged', id: challenge.id, to: toId, expiresAt: challenge.expiresAt } },
      ...(await this.refresh([fromId, toId]))
    ]
    return { ok: true, out }
  }

  /** The challenger withdraws. */
  async cancel(id: string, byId: string): Promise<ChallengeResult> {
    const challenge = await this.store.getChallenge(id)
    if (!challenge || challenge.from !== byId) return { ok: false, error: 'unknown-challenge' }
    await this.store.deleteChallenge(id)
    await this.lobby.touch(byId)
    return {
      ok: true,
      out: [
        { to: challenge.to, msg: { t: 'challenge-end', id, reason: 'cancelled' } },
        ...(await this.refresh([challenge.from, challenge.to]))
      ]
    }
  }

  /** The target declines: the challenger is told, and cannot challenge them again for `declineCooldownMs`. */
  async decline(id: string, byId: string): Promise<ChallengeResult> {
    const challenge = await this.store.getChallenge(id)
    if (!challenge || challenge.to !== byId) return { ok: false, error: 'unknown-challenge' }
    await this.store.deleteChallenge(id)
    await this.store.setCooldown(
      this.cooldownKey(challenge.from, challenge.to),
      Date.now() + this.limits.declineCooldownMs
    )
    await this.lobby.touch(byId)
    return {
      ok: true,
      out: [
        { to: challenge.from, msg: { t: 'challenge-end', id, reason: 'declined' } },
        ...(await this.refresh([challenge.from, challenge.to]))
      ]
    }
  }

  /**
   * The target accepts: a room starts and every other open challenge of either player ends. When no track is free the
   * challenge stays open (until it expires) and the answer is `rooms-full`, so the client can say "a track frees up in about 1 min".
   */
  async accept(id: string, byId: string): Promise<ChallengeResult> {
    const challenge = await this.store.getChallenge(id)
    if (!challenge || challenge.to !== byId || challenge.expiresAt <= Date.now())
      return { ok: false, error: 'unknown-challenge' }
    const room = await this.rooms.create(challenge.from, challenge.to)
    if (!room.ok) return room
    await this.store.deleteChallenge(id)
    const out: Outbound[] = [...room.out]
    for (const other of await this.store.listChallenges()) {
      const involved = [challenge.from, challenge.to]
      if (!involved.includes(other.from) && !involved.includes(other.to)) continue
      await this.store.deleteChallenge(other.id)
      const outgoing = involved.includes(other.from)
      out.push({
        to: outgoing ? other.to : other.from,
        msg: { t: 'challenge-end', id: other.id, reason: outgoing ? 'cancelled' : 'unavailable' }
      })
      out.push(...(await this.refresh([other.from, other.to])))
    }
    return { ok: true, out }
  }

  /** A player left: their open challenges end, and the other side is told. */
  async drop(playerId: string): Promise<Outbound[]> {
    const out: Outbound[] = []
    for (const c of await this.store.listChallenges()) {
      if (c.from !== playerId && c.to !== playerId) continue
      await this.store.deleteChallenge(c.id)
      const other = c.from === playerId ? c.to : c.from
      out.push({
        to: other,
        msg: { t: 'challenge-end', id: c.id, reason: c.from === playerId ? 'cancelled' : 'unavailable' }
      })
      out.push(...(await this.refresh([other])))
    }
    return out
  }

  /** Run every few seconds: expire old challenges, end those whose player is gone, forget old cooldowns. */
  async sweep(): Promise<Outbound[]> {
    const now = Date.now()
    const out: Outbound[] = []
    for (const c of await this.store.listChallenges()) {
      const [from, to] = [await this.lobby.get(c.from), await this.lobby.get(c.to)]
      const gone = !from || !to
      if (!gone && c.expiresAt > now) continue
      await this.store.deleteChallenge(c.id)
      if (from)
        out.push({ to: c.from, msg: { t: 'challenge-end', id: c.id, reason: gone ? 'unavailable' : 'expired' } })
      if (to) out.push({ to: c.to, msg: { t: 'challenge-end', id: c.id, reason: gone ? 'unavailable' : 'expired' } })
      out.push(...(await this.refresh([c.from, c.to])))
    }
    await this.store.purgeCooldowns(now)
    return out
  }

  /** "challenged" while a player is on either end of an open challenge, otherwise "free" (racing is the room's). */
  private async refresh(ids: string[]): Promise<Outbound[]> {
    const open = await this.store.listChallenges()
    const out: Outbound[] = []
    for (const id of new Set(ids)) {
      const player = await this.lobby.get(id)
      if (!player || player.status === 'racing') continue
      const busy = open.some(c => c.from === id || c.to === id)
      out.push(...(await this.lobby.setStatus(id, busy ? 'challenged' : 'free', null)))
    }
    return out
  }
}
