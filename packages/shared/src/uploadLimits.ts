/**
 * File-upload size limits, one named `{ minBytes, maxBytes }` per upload solution. Own file, not `schemas.ts`: nothing here is
 * cached offline, so changing a number must not bust the PWA's offline cache.
 *
 * These are the INNER limits (what the app accepts). The outer walls must sit above them, with headroom for multipart overhead:
 * Caddy `request_body` in `infra/Caddyfile`, the ALPR sidecar's `MAX_UPLOAD_BYTES` (`services/alpr/settings.py`) and Cloudflare's
 * 100 MB free-plan body cap. `apps/api/src/csp/upload-walls.test.ts` fails when a wall drops below a limit. The CMS media library
 * (`UPLOAD_SIZE_LIMIT_BYTES` in `apps/cms`) is outside the workspace and cannot import this file; the same test ties it to Caddy.
 * Procedure for a new upload: `docs/features-reference.md` "Upload size limits" and the `nestjs-new-endpoint` skill.
 */

export const KIB = 1024
export const MIB = 1024 * KIB

export type ByteRange = { readonly minBytes: number; readonly maxBytes: number }

/** A file below 1 KiB is never a usable photo (the smallest real JPEG/WebP header + data is bigger). */
const MIN_PHOTO_BYTES = KIB

export const UPLOAD_LIMITS = {
  /** `/api/recognize*`: plate, VIN, model and document photos (the browser's `shrinkImage` sends at most ~2.5 MB). */
  recognizePhoto: { minBytes: MIN_PHOTO_BYTES, maxBytes: 4 * MIB },
  /** `/api/shares`: a photo to share (re-encoded server side to a much smaller copy). */
  sharePhoto: { minBytes: MIN_PHOTO_BYTES, maxBytes: 3 * MIB },
  /** `/api/speech/transcribe`: a 16 kHz mono 16-bit WAV; 30 s is about 940 KiB. */
  speechAudio: { minBytes: 8 * KIB, maxBytes: MIB },
  /** Fun cards: a photo picked on the device, never uploaded (a phone original is fine, it is shrunk locally). */
  funCardPhoto: { minBytes: MIN_PHOTO_BYTES, maxBytes: 20 * MIB }
} as const satisfies Record<string, ByteRange>

export type UploadKind = keyof typeof UPLOAD_LIMITS

/** `/api` multipart routes: the largest file any of them accepts. This is the `@fastify/multipart` `fileSize` cap in `main.ts`. */
export const API_MULTIPART_MAX_BYTES = Math.max(
  UPLOAD_LIMITS.recognizePhoto.maxBytes,
  UPLOAD_LIMITS.sharePhoto.maxBytes,
  UPLOAD_LIMITS.speechAudio.maxBytes
)

/** The browser's JPEG encoder steps quality down until a photo is under this (`apps/web/src/lib/image-encode.ts`). */
export const PHOTO_ENCODE_TARGET_BYTES = 2_500_000

/** `null` = within the range, else which side it is out of. */
export function checkUploadSize(bytes: number, range: ByteRange): 'too-small' | 'too-large' | null {
  if (bytes < range.minBytes) return 'too-small'
  if (bytes > range.maxBytes) return 'too-large'
  return null
}
