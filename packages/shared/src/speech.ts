/**
 * Voice input: the contract of `/api/speech/*`. Own file, not `schemas.ts`: nothing here is cached offline, so a change
 * must not bust the PWA's offline cache.
 */
import { z } from 'zod'

/** Longest clip the recorder may send; the speech service (`services/asr`) refuses anything longer. */
export const SPEECH_MAX_SECONDS = 30

/** The UI language: one recognition request is one language. */
export const speechLangSchema = z.enum(['ua', 'ru', 'en'])
export type SpeechLang = z.infer<typeof speechLangSchema>

/** `GET /api/speech/status`: microphones stay hidden while `enabled` is false. */
export const speechStatusSchema = z.object({ enabled: z.boolean() })
export type SpeechStatus = z.infer<typeof speechStatusSchema>

/** `POST /api/speech/transcribe`: `text` is empty for silence; `query` is what to search for when it differs from `text`. */
export const transcribeResponseSchema = z.object({ text: z.string(), query: z.string().optional() })
export type TranscribeResponse = z.infer<typeof transcribeResponseSchema>
