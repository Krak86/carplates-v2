import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { API_MULTIPART_MAX_BYTES, KIB, MIB, UPLOAD_LIMITS } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

// The upload limits live in `packages/shared/src/uploadLimits.ts`; every outer wall (Caddy, the ALPR sidecar, Cloudflare) must sit above
// them, or a legitimate upload is cut off before the app can answer with its own message. Walls are read from their source files.
const root = join(import.meta.dirname, '../../../..')
const read = (path: string): string => readFileSync(join(root, path), 'utf8')

/** Form-data overhead (boundary, headers, the other fields) a multipart body carries on top of the file. */
const FORM_OVERHEAD_BYTES = 64 * KIB
/** Cloudflare's request body cap on the free plan. */
const CLOUDFLARE_BODY_CAP_BYTES = 100 * MIB

const caddyMaxSizes = [...read('infra/Caddyfile').matchAll(/request_body\s*\{\s*max_size (\d+)MB\s*\}/g)].map(
  m => Number(m[1]) * MIB
)

describe('upload size walls sit above the inner limits', () => {
  it('Caddy: the api site body cap covers the largest api upload plus form overhead', () => {
    expect(caddyMaxSizes).toHaveLength(3) // [api, cms, wp], in file order
    expect(caddyMaxSizes[0]).toBeGreaterThanOrEqual(API_MULTIPART_MAX_BYTES + FORM_OVERHEAD_BYTES)
  })

  it('Caddy: the cms site cap covers the Strapi media limit and is within the Cloudflare cap', () => {
    const cmsLimit = /UPLOAD_SIZE_LIMIT_BYTES\s*=\s*(\d+)\s*\*\s*1024\s*\*\s*1024/.exec(
      read('apps/cms/src/utils/hardening-config.ts')
    )
    expect(cmsLimit).not.toBeNull()
    const cmsBytes = Number(cmsLimit?.[1]) * MIB
    expect(caddyMaxSizes[1]).toBeGreaterThanOrEqual(cmsBytes + FORM_OVERHEAD_BYTES)
    expect(caddyMaxSizes[1]).toBeLessThanOrEqual(CLOUDFLARE_BODY_CAP_BYTES)
  })

  it("Caddy: the WordPress cap is not below the image's post_max_size (8M)", () => {
    expect(caddyMaxSizes[2]).toBeGreaterThanOrEqual(8 * MIB)
  })

  it('speech service: MAX_BODY is not below the largest clip the api forwards to it', () => {
    const asr = /^const MAX_BODY: usize = 1024 \* 1024 \+ (\d+);/m.exec(read('services/asr/src/main.rs'))
    expect(asr).not.toBeNull()
    expect(MIB + Number(asr?.[1])).toBeGreaterThanOrEqual(UPLOAD_LIMITS.speechAudio.maxBytes)
  })

  it('ALPR sidecar: MAX_UPLOAD_BYTES is not below the largest photo the api forwards to it', () => {
    const alpr = /^MAX_UPLOAD_BYTES\s*=\s*(\d+)\s*\*\s*1024\s*\*\s*1024\s*$/m.exec(read('services/alpr/settings.py'))
    expect(alpr).not.toBeNull()
    expect(Number(alpr?.[1]) * MIB).toBeGreaterThanOrEqual(UPLOAD_LIMITS.recognizePhoto.maxBytes)
  })
})
