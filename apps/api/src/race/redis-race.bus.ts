import { randomBytes } from 'node:crypto'
import { Logger } from '@nestjs/common'
import type { Redis } from 'ioredis'
import { z } from 'zod'
import { serverMessageSchema } from '@carplates/shared'

import type { RaceBus, RaceBusEnvelope } from './race.bus.js'

const envelopeSchema = z.object({
  from: z.string(),
  out: z.array(z.object({ to: z.string(), except: z.string().optional(), msg: serverMessageSchema })),
  closed: z.array(z.string())
})

/** Redis pub/sub between api instances (`race:bus`). Needs its own connection for `subscribe`, so it takes the main one to `duplicate()`. */
export class RedisRaceBus implements RaceBus {
  private readonly logger = new Logger('RaceBus')
  private readonly instance = randomBytes(6).toString('hex')
  private readonly channel: string
  private subscriber: Redis | null = null

  constructor(
    private readonly redis: Redis,
    prefix = 'race'
  ) {
    this.channel = `${prefix}:bus`
  }

  async publish(envelope: RaceBusEnvelope): Promise<void> {
    if (!envelope.out.length && !envelope.closed.length) return
    await this.redis.publish(this.channel, JSON.stringify({ from: this.instance, ...envelope }))
  }

  async subscribe(handler: (envelope: RaceBusEnvelope) => void): Promise<void> {
    const subscriber = this.redis.duplicate()
    subscriber.on('error', () => undefined)
    subscriber.on('message', (_channel: string, raw: string) => {
      try {
        const parsed = envelopeSchema.safeParse(JSON.parse(raw))
        if (parsed.success && parsed.data.from !== this.instance)
          handler({ out: parsed.data.out, closed: parsed.data.closed })
      } catch {
        this.logger.warn('dropped an unreadable bus message')
      }
    })
    await subscriber.subscribe(this.channel)
    this.subscriber = subscriber
  }

  async close(): Promise<void> {
    await this.subscriber?.quit().catch(() => undefined)
    this.subscriber = null
  }
}
