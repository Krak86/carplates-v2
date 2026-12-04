import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { embed } from '@carplates/ai'
import { fileURLToPath } from 'node:url'

import { loadEnv } from '../env.js'

/** Queries embedded at the same time; a burst beyond this is turned away (the model runs one batch at a time on the CPU). */
const MAX_PENDING = 8
/** Distinct recent queries whose vector is kept (384 floats each, a few hundred KB in all). */
const CACHE_SIZE = 500

/** Dev fallback: the cache `pnpm ai:index` fills (the API runs from `apps/api/src/semantic-search`). */
const DEV_CACHE_DIR = fileURLToPath(new URL('../../../../scripts/.cache/models', import.meta.url))

/**
 * Query embeddings through the shared local model (`@carplates/ai`, a lazy singleton: the first query loads about 600 MB).
 * Production reads the weights baked into the image and never downloads; a missing model or a failed load answers 503.
 */
@Injectable()
export class EmbedderService {
  private readonly logger = new Logger(EmbedderService.name)
  private readonly recent = new Map<string, number[]>()
  private pending = 0

  async embedQuery(text: string): Promise<number[]> {
    const cached = this.recent.get(text)
    if (cached) {
      this.recent.delete(text)
      this.recent.set(text, cached) // most recent last
      return cached
    }
    if (this.pending >= MAX_PENDING) throw new ServiceUnavailableException('semantic search is busy, try again')
    const env = loadEnv()
    const production = env.NODE_ENV === 'production'
    const cacheDir = env.AI_MODEL_CACHE_DIR ?? (production ? undefined : DEV_CACHE_DIR)
    if (!cacheDir) throw new ServiceUnavailableException('semantic search is not configured')
    this.pending++
    try {
      const [vector] = await embed([text], 'query', { cacheDir, localOnly: true })
      if (!vector) throw new Error('empty embedding')
      this.remember(text, vector)
      return vector
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err
      this.logger.error(`embedding failed: ${err instanceof Error ? err.message : String(err)}`)
      throw new ServiceUnavailableException('semantic search is unavailable')
    } finally {
      this.pending--
    }
  }

  private remember(text: string, vector: number[]): void {
    this.recent.set(text, vector)
    if (this.recent.size > CACHE_SIZE) this.recent.delete(this.recent.keys().next().value as string)
  }
}
