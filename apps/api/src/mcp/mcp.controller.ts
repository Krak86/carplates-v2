import {
  Body,
  Controller,
  Delete,
  Get,
  Headers as HeadersParam,
  HttpCode,
  HttpException,
  Inject,
  NotFoundException,
  Post,
  Req,
  Res
} from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { PARTNER_KEY_HEADER } from '@carplates/shared'
import { Throttle } from '@nestjs/throttler'
import type { FastifyReply, FastifyRequest } from 'fastify'

import { MCP_THROTTLE } from '@/common/throttle.js'
import { loadEnv } from '@/env.js'
import { McpService } from './mcp.service.js'

/**
 * Remote MCP endpoint for external agents (docs/mcp-plan.md): stateless Streamable HTTP, JSON answers only. Anonymous and
 * read-only; the caller's own model does the reasoning, so no Gemini call is made here. `@Res({ passthrough: true })` only sets
 * the status code (a notification must answer 202); Nest still sends the body. Hidden from Swagger (not a REST route).
 */
@ApiExcludeController()
@Controller('api/mcp')
@Throttle(MCP_THROTTLE)
export class McpController {
  constructor(@Inject(McpService) private readonly mcp: McpService) {}

  @Post()
  @HttpCode(200)
  async rpc(
    @Req() req: FastifyRequest,
    @HeadersParam() headers: Record<string, string | string[] | undefined>,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply
  ): Promise<unknown> {
    if (!loadEnv().MCP_ENABLED) throw new NotFoundException()
    const request = new Request(new URL(req.url, loadEnv().PUBLIC_SITE_URL), {
      method: 'POST',
      headers: toWebHeaders(headers),
      body: JSON.stringify(body ?? null)
    })
    const response = await this.mcp.handle(request, body)
    const text = await response.text()
    const json: unknown = text ? JSON.parse(text) : undefined
    if (!response.ok) throw new HttpException(json ?? { message: response.statusText }, response.status)
    void reply.status(response.status)
    return json
  }

  /** No server-initiated stream in stateless mode: the spec's answer is 405 (the client then just POSTs). */
  @Get()
  @Delete()
  noStream(): never {
    if (!loadEnv().MCP_ENABLED) throw new NotFoundException()
    throw new HttpException('POST only', 405)
  }
}

function toWebHeaders(headers: Record<string, string | string[] | undefined>): Headers {
  const out = new Headers()
  for (const [key, value] of Object.entries(headers)) {
    // The partner key is the guard's business; the MCP SDK never sees it.
    if (value === undefined || key === PARTNER_KEY_HEADER) continue
    out.set(key, Array.isArray(value) ? value.join(', ') : value)
  }
  return out
}
