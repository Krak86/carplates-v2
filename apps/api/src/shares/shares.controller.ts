import {
  Controller,
  Delete,
  Get,
  Body,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  StreamableFile,
  UseGuards,
  UseInterceptors
} from '@nestjs/common'
import { ApiConsumes, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { UPLOAD_LIMITS, retouchShareRequestSchema } from '@carplates/shared'
import type {
  CreateShareResponse,
  MySharesResponse,
  RetouchShareRequest,
  RetouchShareResponse,
  SessionUser,
  ShareMetaResponse
} from '@carplates/shared'
import type { FastifyRequest } from 'fastify'
import { z } from 'zod'

import { AppThrottlerGuard } from '../common/app-throttler.guard.js'
import { CurrentUser, SessionGuard } from '../auth/session.guard.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { readUpload } from '../recognize/read-upload.js'
import { SharePrivacyHeadersGuard, ShareImageInterceptor, ShareImageResult, UserThrottlerGuard } from './share-http.js'
import { SharesService } from './shares.service.js'

/** Creating is the expensive, abusable call: 10/h per user (`default`, tracked by `UserThrottlerGuard`) and 30/h per IP (`long`, the global guard). */
const CREATE_THROTTLE = { default: { limit: 10, ttl: 3_600_000 }, long: { limit: 30, ttl: 3_600_000 } }
/** Retouching re-runs the face blur on the original: 40/h per user, 120/h per IP. */
const RETOUCH_THROTTLE = { default: { limit: 40, ttl: 3_600_000 }, long: { limit: 120, ttl: 3_600_000 } }
/** Link lookups: the token is unguessable, this only bounds a scraper. */
const VIEW_THROTTLE = { default: { limit: 60, ttl: 60_000 } }
/** The image: messenger crawlers share a few IPs and every preview fetches it, so a 429 here shows the generic card instead of the photo. (The global per-IP `medium` 150/min still applies.) */
const IMAGE_THROTTLE = { default: { limit: 120, ttl: 60_000 } }

/**
 * Shareable photo-search links. Owner routes need a session; the two token routes are public capability URLs and stay
 * out of the offline cache, `PUBLIC_API_PATH_PREFIXES` and the sitemap.
 */
@ApiTags('shares')
@Controller('api/shares')
export class SharesController {
  constructor(@Inject(SharesService) private readonly shares: SharesService) {}

  @Post()
  @UseGuards(SessionGuard, UserThrottlerGuard)
  @Throttle(CREATE_THROTTLE)
  @Header('Cache-Control', 'no-store')
  @ApiConsumes('multipart/form-data')
  async create(@CurrentUser() user: SessionUser, @Req() req: FastifyRequest): Promise<CreateShareResponse> {
    return this.shares.create(user.id, await readUpload(req, UPLOAD_LIMITS.sharePhoto), user.role)
  }

  @Get()
  @UseGuards(SessionGuard)
  @Header('Cache-Control', 'no-store')
  listMine(@CurrentUser() user: SessionUser): Promise<MySharesResponse> {
    return this.shares.listMine(user.id, user.role)
  }

  @Delete(':id')
  @UseGuards(SessionGuard)
  @HttpCode(204)
  async remove(@CurrentUser() user: SessionUser, @Param('id', zodParam(z.uuid())) id: string): Promise<void> {
    await this.shares.remove(user.id, id)
  }

  /** Manual blur editor: re-renders the copy from the unblurred upload with the user's strokes; the link keeps working. */
  @Post(':id/retouch')
  @HttpCode(200)
  @UseGuards(SessionGuard, UserThrottlerGuard)
  @Throttle(RETOUCH_THROTTLE)
  @Header('Cache-Control', 'no-store')
  async retouch(
    @CurrentUser() user: SessionUser,
    @Param('id', zodParam(z.uuid())) id: string,
    @Body(zodParam(retouchShareRequestSchema)) body: RetouchShareRequest
  ): Promise<RetouchShareResponse> {
    return { removed: await this.shares.retouch(user.id, id, body.strokes) }
  }

  /** Confirm / done: deletes the private unblurred upload (the blur can no longer be edited). */
  @Delete(':id/original')
  @UseGuards(SessionGuard)
  @HttpCode(204)
  async dropOriginal(@CurrentUser() user: SessionUser, @Param('id', zodParam(z.uuid())) id: string): Promise<void> {
    await this.shares.dropOriginal(user.id, id)
  }

  /** The owner's photo by share id; `/image` below is the public, token-keyed one. */
  @Get(':id/preview')
  @UseGuards(SessionGuard, SharePrivacyHeadersGuard)
  @UseInterceptors(ShareImageInterceptor)
  async preview(
    @CurrentUser() user: SessionUser,
    @Param('id', zodParam(z.uuid())) id: string
  ): Promise<ShareImageResult> {
    const { stream, length, maxAgeS } = await this.shares.ownImage(user.id, id)
    return new ShareImageResult(new StreamableFile(stream, { type: 'image/jpeg', ...(length && { length }) }), maxAgeS)
  }

  @Get(':token')
  @UseGuards(SharePrivacyHeadersGuard, AppThrottlerGuard)
  @Throttle(VIEW_THROTTLE)
  @Header('Cache-Control', 'no-store')
  describe(@Param('token') token: string): Promise<ShareMetaResponse> {
    return this.shares.describe(token)
  }

  @Get(':token/image')
  @UseGuards(SharePrivacyHeadersGuard, AppThrottlerGuard)
  @UseInterceptors(ShareImageInterceptor)
  @Throttle(IMAGE_THROTTLE)
  async image(@Param('token') token: string): Promise<ShareImageResult> {
    const { stream, length, maxAgeS } = await this.shares.image(token)
    return new ShareImageResult(new StreamableFile(stream, { type: 'image/jpeg', ...(length && { length }) }), maxAgeS)
  }

  /** The same photo with the plates outlined: what `og:image` points at (link previews). */
  @Get(':token/og')
  @UseGuards(SharePrivacyHeadersGuard, AppThrottlerGuard)
  @UseInterceptors(ShareImageInterceptor)
  @Throttle(IMAGE_THROTTLE)
  async ogImage(@Param('token') token: string): Promise<ShareImageResult> {
    const { body, maxAgeS } = await this.shares.previewImage(token)
    return new ShareImageResult(new StreamableFile(body, { type: 'image/jpeg', length: body.byteLength }), maxAgeS)
  }
}
