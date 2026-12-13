import { Module } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'

import { throttleStorage } from '../common/throttle.js'
import { loadEnv, throttleDisabled } from '../env.js'

import { ChallengeService } from './challenge.service.js'
import { LobbyService } from './lobby.service.js'
import { LocalRaceBus, type RaceBus } from './race.bus.js'
import { raceLimitsFromEnv } from './race.config.js'
import { RaceAdminController } from './race-admin.controller.js'
import { RaceGateway } from './race.gateway.js'
import { RaceMetricsService } from './race.metrics.js'
import { RaceRedisService } from './race.redis.js'
import { MemoryRaceStore, type RaceStore } from './race.store.js'
import {
  RACE_BUS,
  RACE_LIMITS,
  RACE_OPTIONS,
  RACE_RNG,
  RACE_STORE,
  type RaceLimitsValue,
  type RaceOptions
} from './race.types.js'
import { RedisRaceBus } from './redis-race.bus.js'
import { RedisRaceStore } from './redis-race.store.js'
import { RoomService } from './room.service.js'

/** A room key outlives the 10 minute cap by this long, then Redis drops it by itself. */
const ROOM_KEY_GRACE_MS = 5 * 60_000

/**
 * Racer multiplayer (docs/race-multiplayer-plan.md): the WebSocket gateway `/api/race/ws` over the lobby, challenge and room
 * services. Redis when `REDIS_URL` is set (lobby, rooms, pub/sub between api instances), else memory.
 */
@Module({
  // Only for its storage: the gateway counts new connections per IP on the same store as the HTTP limits.
  imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 10 }], storage: throttleStorage() })],
  controllers: [RaceAdminController],
  providers: [
    RaceRedisService,
    { provide: RACE_LIMITS, useFactory: (): RaceLimitsValue => raceLimitsFromEnv(loadEnv()) },
    { provide: RACE_RNG, useValue: Math.random },
    {
      provide: RACE_OPTIONS,
      useFactory: (): RaceOptions => {
        const env = loadEnv()
        return {
          connectThrottle: !throttleDisabled(env),
          origin: env.NODE_ENV === 'production' ? new URL(env.PUBLIC_SITE_URL).origin : null,
          trustProxy: env.TRUST_PROXY
        }
      }
    },
    {
      provide: RACE_STORE,
      inject: [RaceRedisService, RACE_LIMITS],
      useFactory: (redis: RaceRedisService, limits: RaceLimitsValue): RaceStore =>
        redis.client
          ? new RedisRaceStore(redis.client, { roomTtlMs: limits.raceMaxMs + ROOM_KEY_GRACE_MS })
          : new MemoryRaceStore()
    },
    {
      provide: RACE_BUS,
      inject: [RaceRedisService],
      useFactory: (redis: RaceRedisService): RaceBus =>
        redis.client ? new RedisRaceBus(redis.client) : new LocalRaceBus()
    },
    LobbyService,
    RoomService,
    ChallengeService,
    RaceMetricsService,
    RaceGateway
  ]
})
export class RaceModule {}
