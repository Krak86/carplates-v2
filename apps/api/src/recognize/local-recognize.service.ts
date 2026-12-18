import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException
} from '@nestjs/common'
import type { PhotoServerStep, PhotoVehicle, PlateRecognizeResponse } from '@carplates/shared'

import { fetchJson } from '../common/fetch-json.js'
import { alprLocalEnabled, loadEnv } from '../env.js'
import { photoVehiclesOf } from './photo-vehicles.js'
import { mapPlateReaderResults } from './recognize.mapper.js'
import { RegistryRankService } from './registry-rank.service.js'
import { ACCEPTED_MIME, UNSUPPORTED_IMAGE_MESSAGE } from './read-upload.js'
import {
  plateReaderResponseSchema,
  vinReaderResponseSchema,
  type PlateReaderResponse,
  type PlateReaderResult,
  type UploadedImage
} from './recognize.types.js'

// Tiled multi-crop inference on the VPS can take well over 10 s; stays under the 60 s requestTimeout in main.ts.
const UPSTREAM_TIMEOUT_MS = 40_000
const UPSTREAM_MAX_BYTES = 1024 * 1024

/**
 * Own-model ALPR (services/alpr, `pnpm alpr:up`) — self-hosted, no token, no
 * per-lookup budget. Same PlateReaderResponse shape as the cloud service, so
 * it reuses mapPlateReaderResults unchanged. See PLAN.md's "Own ALPR model".
 */
@Injectable()
export class LocalRecognizeService {
  private readonly logger = new Logger(LocalRecognizeService.name)
  private readonly env = loadEnv()

  constructor(@Inject(RegistryRankService) private readonly registryRank: RegistryRankService) {}

  /** `documentFallback: false` = a plate in the photo only (shared photos must not accept a registration certificate). */
  async recognize(
    image: UploadedImage,
    options: { documentFallback?: boolean; onStep?: (step: PhotoServerStep) => void } = {}
  ): Promise<PlateRecognizeResponse & { source?: 'document'; vehicles?: PhotoVehicle[] }> {
    if (!alprLocalEnabled(this.env)) {
      throw new ServiceUnavailableException('Local plate recognition is not configured')
    }
    if (image.buffer.byteLength === 0) throw new BadRequestException('Uploaded image is empty')
    if (!ACCEPTED_MIME.has(image.mimetype)) {
      throw new BadRequestException(UNSUPPORTED_IMAGE_MESSAGE)
    }

    const form = new FormData()
    form.append('image', new Blob([image.buffer], { type: image.mimetype }), 'plate')

    let payload: PlateReaderResponse
    options.onStep?.('detect')
    try {
      payload = await fetchJson(`${this.env.ALPR_LOCAL_URL}/recognize`, plateReaderResponseSchema, {
        timeoutMs: UPSTREAM_TIMEOUT_MS,
        maxBytes: UPSTREAM_MAX_BYTES,
        allowInternal: true,
        init: {
          method: 'POST',
          headers: {
            accept: 'application/json',
            ...(this.env.ALPR_API_KEY && { 'x-alpr-key': this.env.ALPR_API_KEY })
          },
          body: form
        }
      })
    } catch (err) {
      this.logger.warn(`Local ALPR request failed: ${(err as Error).message}`)
      throw new BadGatewayException('Plate recognition request failed')
    }

    let candidates = mapPlateReaderResults(payload.results ?? [])
    let fromDocument = false
    if (candidates.length === 0 && options.documentFallback !== false) {
      options.onStep?.('document')
      candidates = mapPlateReaderResults(await this.readDocumentPlates(form))
      fromDocument = candidates.length > 0
    }
    if (candidates.length === 0) throw new NotFoundException('No plate found in the image')
    // `source` and `vehicles` are outside the shared schema (editing it would discard offline data): the web reads them apart.
    const vehicles =
      options.documentFallback !== false && !fromDocument && this.env.PHOTO_VEHICLE_CHECK
        ? photoVehiclesOf(payload.results ?? [])
        : []
    options.onStep?.('registry')
    return {
      candidates: await this.registryRank.rank(candidates),
      ...(fromDocument && { source: 'document' as const }),
      ...(vehicles.length > 0 && { vehicles })
    }
  }

  /**
   * Fallback for a registration certificate (or any printed document): the plate detector finds nothing on a card,
   * so read its text with the VIN route's OCR and offer every plate-shaped token (the mapper drops the rest).
   * Best-effort: a failure here is the same "no plate found" as an empty read.
   */
  private async readDocumentPlates(form: FormData): Promise<PlateReaderResult[]> {
    try {
      const { lines = [] } = await fetchJson(`${this.env.ALPR_LOCAL_URL}/recognize/vin`, vinReaderResponseSchema, {
        timeoutMs: UPSTREAM_TIMEOUT_MS,
        maxBytes: UPSTREAM_MAX_BYTES,
        allowInternal: true,
        init: {
          method: 'POST',
          headers: {
            accept: 'application/json',
            ...(this.env.ALPR_API_KEY && { 'x-alpr-key': this.env.ALPR_API_KEY })
          },
          body: form
        }
      })
      return lines.flatMap(({ text, score, box }) =>
        text
          .split(/\s+/)
          .filter(Boolean)
          .map(plate => ({ plate, score, ...(box && { box }) }))
      )
    } catch {
      return []
    }
  }
}
