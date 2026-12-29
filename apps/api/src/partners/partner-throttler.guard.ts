import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { getOptionsToken, ThrottlerStorage } from '@nestjs/throttler'
import type { ThrottlerModuleOptions, ThrottlerRequest } from '@nestjs/throttler'
import {
  PARTNER_KEY_HEADER,
  PARTNER_KEY_INVALID,
  PARTNER_KEY_IP_LIMIT,
  PARTNER_KEY_QUOTA_EXCEEDED,
  PARTNER_KEY_TIER
} from '@carplates/shared'

import { AppThrottlerGuard } from '@/common/app-throttler.guard.js'
import { skipThrottle } from '@/common/throttle.js'
import { PUBLIC_API_PATH_PREFIXES } from '@/openapi/public-doc.js'

import { secondsToNextUtcDay } from './helpers.js'
import { PartnerKeyAccessService } from './partner-key-access.service.js'
import type { ActivePartnerKey } from './partner-key-access.service.js'

type KeyedRequest = {
  url: string
  ip: string
  headers: Record<string, unknown>
  /** The matched route pattern (Fastify), so an encoded or oddly-cased URL cannot choose the tier. */
  routeOptions?: { url?: string }
  partnerKey?: ActivePartnerKey
}
type Reply = { header: (name: string, value: string | number) => unknown }

const KEY_PATH_PREFIXES: readonly string[] = [...PUBLIC_API_PATH_PREFIXES, '/api/mcp']

/** A key counts on the public API and MCP only: everywhere else (plate and VIN lookups above all) the header is ignored. */
export const isPartnerKeyPath = (path: string): boolean =>
  KEY_PATH_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))

/**
 * The global throttler guard plus the partner key tier (docs/stack-expansion-plan.md 11.9a). A request with `x-api-key` on a
 * key path is: capped per IP, looked up (401 if refused), rate-limited **per key** with `PARTNER_KEY_TIER` in place of the
 * route's limits, then counted against the daily quota. Only rate-admitted requests spend the quota.
 */
@Injectable()
export class PartnerThrottlerGuard extends AppThrottlerGuard {
  constructor(
    @Inject(getOptionsToken()) options: ThrottlerModuleOptions,
    @Inject(ThrottlerStorage) storageService: ThrottlerStorage,
    @Inject(Reflector) reflector: Reflector,
    @Inject(PartnerKeyAccessService) private readonly access: PartnerKeyAccessService
  ) {
    super(options, storageService, reflector)
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp()
    const req = http.getRequest<KeyedRequest>()
    const header = req.headers?.[PARTNER_KEY_HEADER]
    if (header === undefined || skipThrottle(context) || !isPartnerKeyPath(req.routeOptions?.url ?? req.url)) {
      return super.canActivate(context)
    }
    const reply = http.getResponse<Reply>()

    const { limit, ttl } = PARTNER_KEY_IP_LIMIT
    const seen = await this.storageService.increment(`partner-key-ip:${req.ip}`, ttl, limit, 0, 'partner-key-ip')
    if (seen.totalHits > limit) this.refuse(reply, HttpStatus.TOO_MANY_REQUESTS, 'Too Many Requests', seen.timeToExpire)

    const key = await this.access.resolve(header)
    if (!key) this.refuse(reply, HttpStatus.UNAUTHORIZED, PARTNER_KEY_INVALID)
    req.partnerKey = key

    if (!(await super.canActivate(context))) return false

    if (!(await this.access.consume(key))) {
      this.refuse(reply, HttpStatus.TOO_MANY_REQUESTS, PARTNER_KEY_QUOTA_EXCEEDED, secondsToNextUtcDay(Date.now()))
    }
    return true
  }

  protected override handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const key = props.context.switchToHttp().getRequest<KeyedRequest>().partnerKey
    const name = props.throttler.name
    if (!key || !(name === 'short' || name === 'medium' || name === 'long')) return super.handleRequest(props)
    const { limit, ttl } = PARTNER_KEY_TIER[name]
    return super.handleRequest({
      ...props,
      limit,
      ttl,
      blockDuration: ttl,
      getTracker: () => Promise.resolve(`key:${key.id}`)
    })
  }

  private refuse(reply: Reply, status: HttpStatus, message: string, retryAfter?: number): never {
    reply.header('Cache-Control', 'no-store')
    if (retryAfter !== undefined) reply.header('Retry-After', retryAfter)
    throw new HttpException(message, status)
  }
}
