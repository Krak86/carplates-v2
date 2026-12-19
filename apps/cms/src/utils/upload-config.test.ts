import s3Provider from '@strapi/provider-upload-aws-s3'
import { describe, expect, it } from 'vitest'
import {
  buildSecurityMiddleware,
  buildUploadProviderConfig,
  DEFAULT_UPLOAD_PROVIDER,
  R2_ENV_NAMES,
  readR2Settings,
  resolveUploadProvider,
  uploadPublicOrigin,
  type EnvSource
} from './upload-config'

const r2Env: EnvSource = {
  UPLOAD_PROVIDER: 'aws-s3',
  CMS_R2_ACCESS_KEY_ID: 'key-id',
  CMS_R2_SECRET_ACCESS_KEY: 'key-secret',
  CMS_R2_BUCKET: 'carsua-cms-media',
  CMS_R2_ENDPOINT: 'https://abc123.r2.cloudflarestorage.com',
  CMS_R2_PUBLIC_URL: 'https://media.carsua.app/'
}

describe('resolveUploadProvider', () => {
  it('defaults to the local provider (dev)', () => {
    expect(DEFAULT_UPLOAD_PROVIDER).toBe('local')
    expect(resolveUploadProvider({})).toBe('local')
    expect(resolveUploadProvider({ UPLOAD_PROVIDER: '' })).toBe('local')
    expect(resolveUploadProvider({ UPLOAD_PROVIDER: '  ' })).toBe('local')
  })

  it('accepts local and aws-s3', () => {
    expect(resolveUploadProvider({ UPLOAD_PROVIDER: 'local' })).toBe('local')
    expect(resolveUploadProvider({ UPLOAD_PROVIDER: 'aws-s3' })).toBe('aws-s3')
  })

  it('refuses anything else instead of silently using the disk', () => {
    expect(() => resolveUploadProvider({ UPLOAD_PROVIDER: 'r2' })).toThrow(
      /UPLOAD_PROVIDER must be one of local, aws-s3/
    )
  })
})

describe('readR2Settings', () => {
  it('reads and normalises the settings', () => {
    expect(readR2Settings(r2Env)).toEqual({
      accessKeyId: 'key-id',
      secretAccessKey: 'key-secret',
      bucket: 'carsua-cms-media',
      endpoint: 'https://abc123.r2.cloudflarestorage.com',
      publicUrl: 'https://media.carsua.app'
    })
  })

  it('keeps a path on the public URL and drops the trailing slash', () => {
    expect(readR2Settings({ ...r2Env, CMS_R2_PUBLIC_URL: 'https://cdn.example.com/cms//' }).publicUrl).toBe(
      'https://cdn.example.com/cms'
    )
  })

  it('lists every missing name', () => {
    expect(() => readR2Settings({ UPLOAD_PROVIDER: 'aws-s3' })).toThrow(R2_ENV_NAMES.join(', '))
    expect(() => readR2Settings({ ...r2Env, CMS_R2_BUCKET: ' ', CMS_R2_PUBLIC_URL: undefined })).toThrow(
      'needs CMS_R2_BUCKET, CMS_R2_PUBLIC_URL'
    )
  })

  it('requires https URLs', () => {
    expect(() => readR2Settings({ ...r2Env, CMS_R2_PUBLIC_URL: 'http://media.carsua.app' })).toThrow(
      /CMS_R2_PUBLIC_URL/
    )
    expect(() => readR2Settings({ ...r2Env, CMS_R2_ENDPOINT: 'abc123.r2.cloudflarestorage.com' })).toThrow(
      /CMS_R2_ENDPOINT/
    )
  })

  it('never puts a secret in an error message', () => {
    expect(() => readR2Settings({ ...r2Env, CMS_R2_PUBLIC_URL: 'nope' })).not.toThrow(/key-secret|key-id/)
  })
})

describe('buildUploadProviderConfig', () => {
  it('returns nothing for the local provider, so Strapi keeps its default', () => {
    expect(buildUploadProviderConfig({})).toBeUndefined()
    expect(buildUploadProviderConfig({ UPLOAD_PROVIDER: 'local', CMS_R2_BUCKET: 'ignored' })).toBeUndefined()
  })

  it('builds the R2 config for the S3 provider', () => {
    const config = buildUploadProviderConfig(r2Env)
    expect(config?.provider).toBe('aws-s3')
    expect(config?.providerOptions.baseUrl).toBe('https://media.carsua.app')
    const s3 = config?.providerOptions.s3Options
    expect(s3?.endpoint).toBe('https://abc123.r2.cloudflarestorage.com')
    expect(s3?.region).toBe('auto')
    expect(s3?.credentials).toEqual({ accessKeyId: 'key-id', secretAccessKey: 'key-secret' })
    expect(s3?.params.Bucket).toBe('carsua-cms-media')
    expect(s3?.requestChecksumCalculation).toBe('WHEN_REQUIRED')
    expect(s3?.responseChecksumValidation).toBe('WHEN_REQUIRED')
  })

  it('keeps an ACL key that is undefined (R2 has no ACLs, the provider would default to public-read when the key is absent)', () => {
    const params = buildUploadProviderConfig(r2Env)?.providerOptions.s3Options.params
    expect(params).toBeDefined()
    expect('ACL' in (params ?? {})).toBe(true)
    expect(params?.ACL).toBeUndefined()
  })

  it('is accepted by the installed provider (init builds an S3 client, no network, not private)', () => {
    const options = buildUploadProviderConfig(r2Env)?.providerOptions
    expect(options).toBeDefined()
    // The cast: the provider's InitOptions is an index-signature type, our literal has an optional `ACL: undefined`.
    const provider = s3Provider.init(options as Parameters<typeof s3Provider.init>[0])
    expect(provider.isPrivate()).toBe(false)
    expect(typeof provider.upload).toBe('function')
    expect(typeof provider.delete).toBe('function')
  })

  it('fails the boot when R2 is half configured', () => {
    expect(() => buildUploadProviderConfig({ UPLOAD_PROVIDER: 'aws-s3', CMS_R2_BUCKET: 'b' })).toThrow(
      /needs CMS_R2_ACCESS_KEY_ID/
    )
  })
})

describe('uploadPublicOrigin and buildSecurityMiddleware', () => {
  it('has no origin and the plain middleware with the local provider', () => {
    expect(uploadPublicOrigin({})).toBeUndefined()
    expect(buildSecurityMiddleware({})).toBe('strapi::security')
  })

  it('reduces the public URL to its origin', () => {
    expect(uploadPublicOrigin({ ...r2Env, CMS_R2_PUBLIC_URL: 'https://cdn.example.com/cms/' })).toBe(
      'https://cdn.example.com'
    )
  })

  it('adds the R2 host to img-src and media-src and keeps Strapi defaults first', () => {
    const middleware = buildSecurityMiddleware(r2Env)
    expect(middleware).toEqual({
      name: 'strapi::security',
      config: {
        contentSecurityPolicy: {
          useDefaults: true,
          directives: {
            'img-src': ["'self'", 'data:', 'blob:', 'https://market-assets.strapi.io', 'https://media.carsua.app'],
            'media-src': ["'self'", 'data:', 'blob:', 'https://media.carsua.app']
          }
        }
      }
    })
  })

  it('does not widen script-src, connect-src or other directives', () => {
    const middleware = buildSecurityMiddleware(r2Env)
    const directives = typeof middleware === 'string' ? {} : middleware.config.contentSecurityPolicy.directives
    expect(Object.keys(directives).sort()).toEqual(['img-src', 'media-src'])
  })
})
