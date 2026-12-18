import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException
} from '@nestjs/common'
import {
  PHOTO_MODEL_MAX_CARS,
  keepPhotoModelGuesses,
  type PhotoModelCar,
  type PhotoModelGuess,
  type PhotoServerStep,
  type PhotoModelsResponse
} from '@carplates/shared'
import { z } from 'zod'

import { CatalogService } from '../catalog/catalog.service.js'
import { fetchJson } from '../common/fetch-json.js'
import { alprLocalEnabled, loadEnv } from '../env.js'
import { ACCEPTED_MIME, UNSUPPORTED_IMAGE_MESSAGE } from './read-upload.js'
import type { UploadedImage } from './recognize.types.js'

const UPSTREAM_TIMEOUT_MS = 40_000
const UPSTREAM_MAX_BYTES = 1024 * 1024

const alprModelSchema = z.object({
  results: z.array(
    z.object({
      box: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
      kind: z.string().nullable().optional(),
      guesses: z.array(z.object({ key: z.string(), score: z.number() }))
    })
  )
})

/**
 * "Looks like" cards for a photo without a readable plate: the ALPR container's `/recognize/model` (SigLIP 2 + probe / CLIP,
 * services/alpr/model_guess.py) gives `make/model` catalog keys with scores; this joins them to catalog names and drops weak
 * guesses (`keepPhotoModelGuesses`). Off unless `PHOTO_MODEL_GUESS` is set. The caller treats an empty `cars` as "nothing to show".
 */
@Injectable()
export class ModelGuessService {
  private readonly logger = new Logger(ModelGuessService.name)
  private readonly env = loadEnv()

  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  async recognize(
    image: UploadedImage,
    options: { onStep?: (step: PhotoServerStep) => void } = {}
  ): Promise<PhotoModelsResponse> {
    if (!alprLocalEnabled(this.env) || !this.env.PHOTO_MODEL_GUESS) {
      throw new ServiceUnavailableException('Car model guess is not enabled')
    }
    if (image.buffer.byteLength === 0) throw new BadRequestException('Uploaded image is empty')
    if (!ACCEPTED_MIME.has(image.mimetype)) throw new BadRequestException(UNSUPPORTED_IMAGE_MESSAGE)

    const form = new FormData()
    form.append('image', new Blob([image.buffer], { type: image.mimetype }), 'car')
    let payload: z.infer<typeof alprModelSchema>
    options.onStep?.('cars')
    try {
      payload = await fetchJson(`${this.env.ALPR_LOCAL_URL}/recognize/model`, alprModelSchema, {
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
      this.logger.warn(`Local model guess request failed: ${(err as Error).message}`)
      throw new BadGatewayException('Car model guess request failed')
    }

    options.onStep?.('compare')
    const cars: PhotoModelCar[] = []
    for (const r of payload.results.slice(0, PHOTO_MODEL_MAX_CARS)) {
      const named: PhotoModelGuess[] = []
      for (const g of r.guesses) {
        const [make = '', model = ''] = g.key.split('/')
        const page = await this.catalog.get(make, model)
        if (page) named.push({ make, model, makeName: page.makeName, modelName: page.modelName, score: g.score })
      }
      const guesses = keepPhotoModelGuesses(named)
      if (guesses.length > 0) cars.push({ box: r.box, kind: r.kind ?? null, guesses })
    }
    return { cars }
  }
}
