import { Inject, Injectable, Logger } from '@nestjs/common'
import type { RaceMetrics } from '@carplates/shared'

import { LobbyService } from './lobby.service.js'
import { RoomService } from './room.service.js'
import { RACE_LIMITS, type RaceLimitsValue } from './race.types.js'

const LOG_EVERY_MS = 60_000

/**
 * Numbers for tuning the limits (plan section 5): players online, races running, client messages per second. The first two come
 * from the store (every api instance); the message rate and socket count are this instance's. Read through
 * `GET /api/admin/race`, and written to the log once a minute (Loki picks the JSON line up).
 */
@Injectable()
export class RaceMetricsService {
  private readonly logger = new Logger('RaceMetrics')
  private connections = 0
  private messages = 0
  private lastTotal = 0
  private lastTickAt = Date.now()
  private rate = 0
  private peak = 0
  private lastLogAt = Date.now()

  constructor(
    @Inject(LobbyService) private readonly lobby: LobbyService,
    @Inject(RoomService) private readonly rooms: RoomService,
    @Inject(RACE_LIMITS) private readonly limits: RaceLimitsValue
  ) {}

  connectionOpened(): void {
    this.connections++
  }
  connectionClosed(): void {
    this.connections = Math.max(0, this.connections - 1)
  }
  /** One client message was received (valid or not). */
  message(): void {
    this.messages++
  }

  /** Called every couple of seconds: the rate is smoothed (half old, half new) so one burst does not read as the load. */
  tick(now = Date.now()): void {
    const seconds = (now - this.lastTickAt) / 1000
    if (seconds <= 0) return
    const instant = (this.messages - this.lastTotal) / seconds
    this.rate = this.rate * 0.5 + instant * 0.5
    this.peak = Math.max(this.peak, this.rate)
    this.lastTotal = this.messages
    this.lastTickAt = now
  }

  async snapshot(): Promise<RaceMetrics> {
    return {
      online: await this.lobby.count(),
      lobbyMax: this.limits.lobbyMax,
      activeRaces: await this.rooms.count(),
      roomsMax: this.limits.roomsMax,
      connections: this.connections,
      messagesPerSecond: Math.round(this.rate * 10) / 10,
      peakMessagesPerSecond: Math.round(this.peak * 10) / 10
    }
  }

  /** A log line every minute while anybody is connected. */
  async logIfDue(now = Date.now()): Promise<void> {
    if (now - this.lastLogAt < LOG_EVERY_MS) return
    this.lastLogAt = now
    const m = await this.snapshot()
    if (!m.online && !m.connections) return
    this.logger.log(
      `race online=${m.online}/${m.lobbyMax} races=${m.activeRaces}/${m.roomsMax} sockets=${m.connections} msgPerSec=${m.messagesPerSecond} peakMsgPerSec=${m.peakMessagesPerSecond}`
    )
  }
}
