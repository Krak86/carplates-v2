import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException
} from '@nestjs/common'
import { spokenToPlate, transcribeResponseSchema, type SpeechLang, type TranscribeResponse } from '@carplates/shared'

import { fetchJson, FetchJsonError } from '../common/fetch-json.js'
import { asrEnabled, loadEnv } from '../env.js'
import { NOT_WAV_MESSAGE } from './read-audio.js'

// Above the service's 2 s queue wait plus about 1 s of work for a 30 s clip; the service has no read timeout of its own.
const UPSTREAM_TIMEOUT_MS = 15_000
const UPSTREAM_MAX_BYTES = 64 * 1024
/** The service takes ISO 639-1 codes, the site's Ukrainian locale is `ua`. */
const ASR_LANG: Record<SpeechLang, string> = { ua: 'uk', ru: 'ru', en: 'en' }

/** Voice input through the self-hosted speech container (services/asr). Neither the audio nor the text is stored or logged. */
@Injectable()
export class SpeechService {
  private readonly logger = new Logger(SpeechService.name)
  private readonly env = loadEnv()

  get enabled(): boolean {
    return asrEnabled(this.env)
  }

  async transcribe(wav: Buffer, lang: SpeechLang): Promise<TranscribeResponse> {
    if (!this.enabled) throw new ServiceUnavailableException('Voice input is not configured')
    try {
      const { text } = await fetchJson(
        `${this.env.ASR_LOCAL_URL}/transcribe?lang=${ASR_LANG[lang]}`,
        transcribeResponseSchema,
        {
          timeoutMs: UPSTREAM_TIMEOUT_MS,
          maxBytes: UPSTREAM_MAX_BYTES,
          allowInternal: true,
          init: { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: new Blob([wav]) }
        }
      )
      const query = spokenToPlate(text, lang)
      return query && query !== text ? { text, query } : { text }
    } catch (err) {
      const status = err instanceof FetchJsonError && err.kind === 'status' ? err.status : undefined
      if (status === 400) throw new BadRequestException(NOT_WAV_MESSAGE)
      if (status === 413) throw new PayloadTooLargeException('Audio is too long')
      if (status === 503) throw new ServiceUnavailableException('Voice input is busy - try again')
      this.logger.warn(`Speech service request failed: ${(err as Error).message}`)
      throw new BadGatewayException('Speech recognition request failed')
    }
  }
}
