import type { IncomingMessage } from 'node:http'
import { Inject, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { ThrottlerStorage } from '@nestjs/throttler'
import { WebSocketGateway } from '@nestjs/websockets'
import type { WebSocket } from 'ws'
import {
  RACE_MESSAGE_MAX_BYTES,
  RACE_MESSAGES_PER_SECOND_MAX,
  RACE_PING_SECONDS,
  parseClientMessage,
  type ClientMessage,
  type KickReason,
  type RaceErrorCode,
  type ServerMessage
} from '@carplates/shared'

import { ChallengeService } from './challenge.service.js'
import { LobbyService } from './lobby.service.js'
import { RACE_BUS, RACE_LIMITS, RACE_OPTIONS, RACE_STORE } from './race.types.js'
import type { Outbound, RaceLimitsValue, RaceOptions } from './race.types.js'
import type { RaceBus, RaceBusEnvelope } from './race.bus.js'
import { RaceMetricsService } from './race.metrics.js'
import type { RaceStore } from './race.store.js'
import { RoomService } from './room.service.js'

/** The slice of a `ws` socket the gateway uses (a fake in tests). */
export type RaceSocket = Pick<
  WebSocket,
  'readyState' | 'bufferedAmount' | 'send' | 'close' | 'terminate' | 'ping' | 'on'
>

const OPEN = 1
export const RACE_WS_PATH = '/api/race/ws'
/** Lobby, challenges, rooms: swept this often. */
export const SWEEP_EVERY_MS = 2000
/** A socket that has not said `hello` by now is closed. */
const HELLO_TIMEOUT_MS = 10_000
/** A client that does not read (more than this queued) is dropped instead of growing the api's memory. */
const MAX_BUFFERED_BYTES = 256 * 1024
const CLOSE_POLICY = 1008
const CLOSE_GOING_AWAY = 1001
const CLOSE_TRY_AGAIN = 1013
const CLOSE_INTERNAL = 1011

type Conn = {
  ws: RaceSocket
  ip: string
  /** Set by `hello`; null before it, and after the player was replaced or removed. */
  id: string | null
  openedAt: number
  /** False from a heartbeat ping until the pong (or any message) arrives. */
  alive: boolean
  windowStart: number
  windowCount: number
  closing: boolean
  /** Messages of one socket run one after the other (they read and write the same records). */
  queue: Promise<void>
}

/** The address the limits count: the first `X-Forwarded-For` entry behind the proxy (like Fastify's `trustProxy`), else the TCP peer. */
export function clientIp(req: Pick<IncomingMessage, 'headers' | 'socket'>, trustProxy: boolean): string {
  if (trustProxy) {
    const header = req.headers['x-forwarded-for']
    const first = (Array.isArray(header) ? header[0] : header)?.split(',')[0]?.trim()
    if (first) return first
  }
  return req.socket.remoteAddress ?? 'unknown'
}

/**
 * The racer's WebSocket endpoint (`/api/race/ws`): one JSON text frame per message, every one parsed with `parseClientMessage`.
 * It owns no game logic: it maps a frame to `LobbyService` / `ChallengeService` / `RoomService`, delivers the `Outbound`s they
 * return (to its own sockets, and over the bus to the other api instances), enforces the per-socket rate and the per-IP caps,
 * and runs the sweep timer. Plan: docs/race-multiplayer-plan.md.
 */
@WebSocketGateway({ path: RACE_WS_PATH, maxPayload: RACE_MESSAGE_MAX_BYTES })
export class RaceGateway implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RaceGateway')
  private readonly conns = new Set<Conn>()
  private readonly byPlayer = new Map<string, Conn>()
  private readonly perIp = new Map<string, number>()
  private sweepTimer: ReturnType<typeof setInterval> | null = null
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private sweeping = false
  private lastWarnAt = 0

  constructor(
    @Inject(LobbyService) private readonly lobby: LobbyService,
    @Inject(ChallengeService) private readonly challenges: ChallengeService,
    @Inject(RoomService) private readonly rooms: RoomService,
    @Inject(RACE_STORE) private readonly store: RaceStore,
    @Inject(RACE_BUS) private readonly bus: RaceBus,
    @Inject(RACE_LIMITS) private readonly limits: RaceLimitsValue,
    @Inject(RACE_OPTIONS) private readonly options: RaceOptions,
    @Inject(ThrottlerStorage) private readonly throttler: ThrottlerStorage,
    @Inject(RaceMetricsService) private readonly metrics: RaceMetricsService
  ) {}

  onModuleInit(): void {
    this.sweepTimer = setInterval(() => void this.sweepOnce(), SWEEP_EVERY_MS)
    this.heartbeatTimer = setInterval(() => this.heartbeat(), RACE_PING_SECONDS * 1000)
    // Not awaited: with Redis down the subscribe waits for the connection, and the api must still boot.
    void this.bus.subscribe(envelope => this.receive(envelope)).catch(error => this.warn('bus subscribe', error))
  }

  async onModuleDestroy(): Promise<void> {
    if (this.sweepTimer) clearInterval(this.sweepTimer)
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer)
    this.sweepTimer = this.heartbeatTimer = null
    // "Going away": the client reconnects (to the other colour after a deploy) and resumes with its token.
    for (const conn of this.conns) conn.ws.close(CLOSE_GOING_AWAY, 'restart')
    await this.bus.close()
  }

  // ── Connections ──

  handleConnection(ws: RaceSocket, req: IncomingMessage): void {
    const ip = clientIp(req, this.options.trustProxy)
    const origin = req.headers.origin
    if (this.options.origin && origin && origin !== this.options.origin) return this.reject(ws, 'bad-message')
    if ((this.perIp.get(ip) ?? 0) >= this.limits.perIpMax) return this.reject(ws, 'ip-limit')

    const conn: Conn = {
      ws,
      ip,
      id: null,
      openedAt: Date.now(),
      alive: true,
      windowStart: 0,
      windowCount: 0,
      closing: false,
      queue: Promise.resolve()
    }
    this.perIp.set(ip, (this.perIp.get(ip) ?? 0) + 1)
    this.conns.add(conn)
    this.metrics.connectionOpened()

    ws.on('message', (data, isBinary) => this.onFrame(conn, data, isBinary))
    ws.on('pong', () => {
      conn.alive = true
    })
    ws.on('error', () => undefined) // `close` follows
    ws.on('close', () => this.onClose(conn))
    // New connections per minute per IP: the api's throttler store (shared through Redis), ahead of the first frame.
    conn.queue = this.connectAllowed(ip).then(allowed => {
      if (allowed) return
      this.sendTo(conn, { t: 'error', code: 'rate-limited' })
      this.close(conn, CLOSE_POLICY, 'rate-limited')
    })
  }

  private reject(ws: RaceSocket, code: RaceErrorCode): void {
    if (ws.readyState === OPEN) ws.send(JSON.stringify({ t: 'error', code } satisfies ServerMessage), () => undefined)
    ws.close(CLOSE_POLICY, code)
  }

  private async connectAllowed(ip: string): Promise<boolean> {
    if (!this.options.connectThrottle) return true
    try {
      const record = await this.throttler.increment(
        `race-connect:${ip}`,
        60_000,
        this.limits.connectsPerMinute,
        0,
        'race-connect'
      )
      return !record.isBlocked
    } catch (error) {
      this.warn('connect throttle', error)
      return true
    }
  }

  private onClose(conn: Conn): void {
    this.conns.delete(conn)
    this.metrics.connectionClosed()
    const left = (this.perIp.get(conn.ip) ?? 1) - 1
    if (left > 0) this.perIp.set(conn.ip, left)
    else this.perIp.delete(conn.ip)
    const id = conn.id
    if (!id || this.byPlayer.get(id) !== conn) return
    this.byPlayer.delete(id)
    conn.queue = conn.queue.then(() => this.lobby.disconnect(id)).catch(error => this.warn('disconnect', error))
  }

  private close(conn: Conn, code: number, reason: string): void {
    conn.closing = true
    conn.ws.close(code, reason)
  }

  // ── Frames ──

  private onFrame(conn: Conn, data: unknown, isBinary: boolean): void {
    if (conn.closing) return
    this.metrics.message()
    conn.alive = true
    const now = Date.now()
    if (now - conn.windowStart >= 1000) {
      conn.windowStart = now
      conn.windowCount = 0
    }
    if (++conn.windowCount > RACE_MESSAGES_PER_SECOND_MAX) {
      conn.closing = true
      conn.queue = conn.queue.then(() => this.abuse(conn)).catch(error => this.warn('abuse', error))
      return
    }
    const text = !isBinary && Buffer.isBuffer(data) ? data.toString('utf8') : null
    conn.queue = conn.queue.then(() => this.handle(conn, text)).catch(error => this.fail(conn, error))
  }

  private async handle(conn: Conn, text: string | null): Promise<void> {
    if (conn.closing && !conn.id) return
    const msg = text === null ? null : parseClientMessage(text)
    if (!msg) return this.sendTo(conn, { t: 'error', code: 'bad-message' })
    if (msg.t === 'ping') return this.sendTo(conn, { t: 'pong' }) // not an action: it must not reset the idle timer
    if (msg.t === 'hello') return this.hello(conn, msg)
    const id = conn.id
    if (!id) return this.sendTo(conn, { t: 'error', code: 'not-joined' })
    // `state` flows only while racing, which the lobby sweep skips, and the finish touches both players.
    if (msg.t !== 'state') await this.lobby.touch(id)

    switch (msg.t) {
      case 'here':
        return
      case 'reroll': {
        const r = await this.lobby.reroll(id)
        return this.finishWith(conn, r.ok ? r.out : [], r.ok ? undefined : r.error)
      }
      case 'car':
        return this.finishWith(conn, await this.lobby.setCar(id, msg.car))
      case 'challenge':
        return this.fromResult(conn, await this.challenges.create(id, msg.to))
      case 'cancel':
        return this.fromResult(conn, await this.challenges.cancel(msg.id, id))
      case 'accept':
        return this.fromResult(conn, await this.challenges.accept(msg.id, id))
      case 'decline':
        return this.fromResult(conn, await this.challenges.decline(msg.id, id))
      case 'state': {
        const r = await this.rooms.state(id, { z: msg.z, x: msg.x, speed: msg.speed, bumps: msg.bumps })
        return this.finishWith(conn, r.out, r.error)
      }
      case 'hit': {
        const r = await this.rooms.hit(id, { id: msg.id, side: msg.side, rear: msg.rear })
        return this.finishWith(conn, r.out, r.error)
      }
      case 'finish': {
        const r = await this.rooms.finish(id)
        return this.finishWith(conn, r.out, r.error)
      }
      case 'forfeit': {
        const r = await this.rooms.forfeit(id, msg.wreck ? 'wreck' : 'forfeit')
        return this.finishWith(conn, r.out, r.error)
      }
    }
  }

  private async fromResult(
    conn: Conn,
    result: { ok: true; out: Outbound[] } | { ok: false; error: RaceErrorCode }
  ): Promise<void> {
    return this.finishWith(conn, result.ok ? result.out : [], result.ok ? undefined : result.error)
  }

  /** Deliver what the service returned, then tell the sender why it was refused (the order a client reads them in). */
  private async finishWith(conn: Conn, out: Outbound[], error?: RaceErrorCode): Promise<void> {
    await this.dispatch(out)
    if (error) this.sendTo(conn, { t: 'error', code: error })
  }

  private async hello(conn: Conn, msg: Extract<ClientMessage, { t: 'hello' }>): Promise<void> {
    if (conn.id) return this.sendTo(conn, { t: 'error', code: 'bad-message' })
    const result = msg.resume ? await this.lobby.resume(msg.resume) : await this.lobby.join(msg.car)
    if (!result.ok) {
      this.sendTo(conn, { t: 'error', code: result.error })
      if (result.error === 'lobby-full') this.close(conn, CLOSE_TRY_AGAIN, 'lobby-full')
      return
    }
    const id = result.player.id
    const previous = this.byPlayer.get(id)
    if (previous && previous !== conn) {
      // The same player on a new socket (a reconnect that beat the old socket's close, or a second tab with the token).
      previous.id = null
      this.sendTo(previous, { t: 'kick', reason: 'replaced' })
      this.close(previous, 1000, 'replaced')
    }
    conn.id = id
    this.byPlayer.set(id, conn)
    // A resume during a race: `welcome` + `lobby` do not carry the race, so send `start` again.
    const out = msg.resume ? [...result.out, ...(await this.rooms.resend(id))] : result.out
    await this.dispatch(out)
  }

  /** More than `RACE_MESSAGES_PER_SECOND_MAX` frames in a second: the player is removed for good and the socket closed. */
  private async abuse(conn: Conn): Promise<void> {
    const id = conn.id
    this.sendTo(conn, { t: 'kick', reason: 'abuse' satisfies KickReason })
    this.close(conn, CLOSE_POLICY, 'rate-limited')
    if (!id) return
    conn.id = null
    if (this.byPlayer.get(id) === conn) this.byPlayer.delete(id)
    await this.removePlayer(id)
  }

  /** A player leaves for good (kick, abuse): forfeit the race, end the challenges, drop from the lobby, tell everyone. */
  private async removePlayer(id: string): Promise<void> {
    const out: Outbound[] = [
      ...(await this.rooms.drop(id)).out,
      ...(await this.challenges.drop(id)),
      ...(await this.lobby.remove(id))
    ]
    await this.dispatch(out, [id])
  }

  private async fail(conn: Conn, error: unknown): Promise<void> {
    this.warn('message', error)
    this.close(conn, CLOSE_INTERNAL, 'error') // the client reconnects and resumes
  }

  // ── Delivery ──

  private sendTo(conn: Conn, msg: ServerMessage): void {
    this.sendRaw(conn, JSON.stringify(msg))
  }

  private sendRaw(conn: Conn, data: string): void {
    const ws = conn.ws
    if (ws.readyState !== OPEN) return
    if (ws.bufferedAmount > MAX_BUFFERED_BYTES) return void ws.terminate()
    ws.send(data, () => undefined)
  }

  /** To the sockets of this instance. */
  private deliver(out: Outbound[]): void {
    for (const o of out) {
      const data = JSON.stringify(o.msg)
      if (o.to === 'all') {
        for (const conn of this.byPlayer.values()) if (conn.id !== o.except) this.sendRaw(conn, data)
      } else {
        const conn = this.byPlayer.get(o.to)
        if (conn) this.sendRaw(conn, data)
      }
    }
  }

  private closeLocal(ids: string[]): void {
    for (const id of ids) {
      const conn = this.byPlayer.get(id)
      if (!conn) continue
      this.byPlayer.delete(id)
      conn.id = null
      this.close(conn, 1000, 'removed')
    }
  }

  private receive(envelope: RaceBusEnvelope): void {
    this.deliver(envelope.out)
    this.closeLocal(envelope.closed)
  }

  /** Deliver locally, close the sockets of removed players, and pass on to the other instances what may be for their sockets. */
  private async dispatch(out: Outbound[], removed: string[] = []): Promise<void> {
    const remote = out.filter(o => o.to === 'all' || !this.byPlayer.has(o.to))
    this.deliver(out)
    this.closeLocal(removed)
    if (!remote.length && !removed.length) return
    await this.bus.publish({ out: remote, closed: removed }).catch(error => this.warn('bus publish', error))
  }

  // ── Timers ──

  private heartbeat(): void {
    for (const conn of this.conns) {
      if (!conn.alive) {
        conn.ws.terminate()
        continue
      }
      conn.alive = false
      conn.ws.ping()
    }
  }

  /** Every ~2 s: the lobby sweep, then challenges, then rooms (rooms last: they need to see who the lobby dropped). */
  async sweepOnce(): Promise<void> {
    if (this.sweeping) return
    this.sweeping = true
    try {
      const now = Date.now()
      this.metrics.tick(now)
      for (const conn of this.conns)
        if (!conn.id && !conn.closing && now - conn.openedAt > HELLO_TIMEOUT_MS)
          this.close(conn, CLOSE_POLICY, 'no-hello')
      // One instance sweeps (blue and green overlap during a deploy); its output reaches the others over the bus.
      if (!(await this.store.tryLock('sweep', SWEEP_EVERY_MS - 500))) return
      const lobbySweep = await this.lobby.sweep()
      const out: Outbound[] = [...lobbySweep.out]
      for (const id of lobbySweep.removed) {
        out.push(...(await this.challenges.drop(id)))
        out.push(...(await this.rooms.drop(id)).out)
      }
      out.push(...(await this.challenges.sweep()))
      out.push(...(await this.rooms.sweep()))
      await this.dispatch(out, lobbySweep.removed)
      await this.metrics.logIfDue(now)
    } catch (error) {
      this.warn('sweep', error)
    } finally {
      this.sweeping = false
    }
  }

  /** A Redis outage must not flood the log: one line a minute. */
  private warn(what: string, error: unknown): void {
    const now = Date.now()
    if (now - this.lastWarnAt < 60_000) return
    this.lastWarnAt = now
    this.logger.warn(`${what} failed: ${error instanceof Error ? error.message : String(error)}`)
  }
}
