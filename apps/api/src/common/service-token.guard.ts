import { timingSafeEqual } from 'node:crypto'

import { Injectable, UnauthorizedException } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'

import { loadEnv } from '../env.js'

/** Constant-time compare of a presented header value with the expected secret; false when either is missing. */
export function serviceTokenMatches(presented: string | string[] | undefined, expected: string | undefined): boolean {
  if (!expected || typeof presented !== 'string') return false
  const a = Buffer.from(presented)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Service-to-service auth for the Next console: header `x-service-token` must equal `CONSOLE_SERVICE_TOKEN`; 401 otherwise (also when unset). */
@Injectable()
export class ServiceTokenGuard implements CanActivate {
  private readonly token = loadEnv().CONSOLE_SERVICE_TOKEN

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<FastifyRequest>()
    if (!serviceTokenMatches(req.headers['x-service-token'], this.token)) {
      throw new UnauthorizedException('Service token required')
    }
    return true
  }
}
