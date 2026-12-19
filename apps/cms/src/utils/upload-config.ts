// Upload provider selection (plan 3.6). Pure functions over an env-like record so they are unit-tested without booting Strapi;
// config/plugins.ts and config/middlewares.ts only call them with `process.env`.
//
// UPLOAD_PROVIDER=local (default, dev): Strapi's local provider writes to public/uploads.
// UPLOAD_PROVIDER=aws-s3 (prod): Cloudflare R2 through @strapi/provider-upload-aws-s3, media never lands on the VPS disk.
// A half-configured R2 fails the boot with the list of missing names instead of silently falling back to the disk.

export const UPLOAD_PROVIDERS = ['local', 'aws-s3'] as const
export type UploadProvider = (typeof UPLOAD_PROVIDERS)[number]
export const DEFAULT_UPLOAD_PROVIDER: UploadProvider = 'local'

export type EnvSource = Record<string, string | undefined>

// CMS_R2_* (not R2_*): the backup job already owns R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_ENDPOINT, and these keys must be scoped to the media bucket only.
export const R2_ENV_NAMES = [
  'CMS_R2_ACCESS_KEY_ID',
  'CMS_R2_SECRET_ACCESS_KEY',
  'CMS_R2_BUCKET',
  'CMS_R2_ENDPOINT',
  'CMS_R2_PUBLIC_URL'
] as const

export type R2Settings = {
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  endpoint: string
  publicUrl: string
}

const read = (env: EnvSource, name: string): string => env[name]?.trim() ?? ''

export const resolveUploadProvider = (env: EnvSource): UploadProvider => {
  const value = read(env, 'UPLOAD_PROVIDER')
  if (value === '') return DEFAULT_UPLOAD_PROVIDER
  const provider = UPLOAD_PROVIDERS.find(candidate => candidate === value)
  if (provider === undefined) {
    throw new Error(`UPLOAD_PROVIDER must be one of ${UPLOAD_PROVIDERS.join(', ')} (got "${value}")`)
  }
  return provider
}

const assertHttpsUrl = (name: string, value: string): URL => {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} must be an absolute https URL`)
  }
  if (url.protocol !== 'https:') throw new Error(`${name} must be an absolute https URL`)
  return url
}

export const readR2Settings = (env: EnvSource): R2Settings => {
  const missing = R2_ENV_NAMES.filter(name => read(env, name) === '')
  if (missing.length > 0) {
    throw new Error(`UPLOAD_PROVIDER=aws-s3 needs ${missing.join(', ')}`)
  }
  const endpoint = assertHttpsUrl('CMS_R2_ENDPOINT', read(env, 'CMS_R2_ENDPOINT'))
  const publicUrl = assertHttpsUrl('CMS_R2_PUBLIC_URL', read(env, 'CMS_R2_PUBLIC_URL'))
  return {
    accessKeyId: read(env, 'CMS_R2_ACCESS_KEY_ID'),
    secretAccessKey: read(env, 'CMS_R2_SECRET_ACCESS_KEY'),
    bucket: read(env, 'CMS_R2_BUCKET'),
    endpoint: endpoint.origin,
    // Trailing slash stripped: the provider joins `${baseUrl}/${key}`.
    publicUrl: publicUrl.href.replace(/\/+$/, '')
  }
}

// `undefined` = keep Strapi's default (local) provider.
export const buildUploadProviderConfig = (env: EnvSource) => {
  if (resolveUploadProvider(env) !== 'aws-s3') return undefined
  const r2 = readR2Settings(env)
  return {
    provider: 'aws-s3',
    providerOptions: {
      // R2 has no per-object URL: files are read through the bucket's public custom domain, so baseUrl is mandatory.
      baseUrl: r2.publicUrl,
      s3Options: {
        credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey },
        endpoint: r2.endpoint,
        region: 'auto',
        // The AWS SDK adds CRC checksums to every request by default; R2 documents UNSIGNED-PAYLOAD / WHEN_REQUIRED for uploads.
        requestChecksumCalculation: 'WHEN_REQUIRED' as const,
        responseChecksumValidation: 'WHEN_REQUIRED' as const,
        params: {
          Bucket: r2.bucket,
          // R2 rejects ACL headers. The provider only skips its `public-read` default when the key is present, so it is present and undefined.
          ACL: undefined
        }
      }
    },
    // Upload, stream upload and delete take no extra S3 params.
    actionOptions: { upload: {}, uploadStream: {}, delete: {} }
  }
}

// Origin of the R2 public domain for the admin's CSP (thumbnails in the media library), or undefined with the local provider.
export const uploadPublicOrigin = (env: EnvSource): string | undefined => {
  if (resolveUploadProvider(env) !== 'aws-s3') return undefined
  return new URL(readR2Settings(env).publicUrl).origin
}

// Strapi's defaults (CSP_DEFAULTS in @strapi/utils) repeated in full: the security middleware merges arrays by index, so the entries
// must start with the same values and only append the media host.
const CSP_IMG_SRC_DEFAULTS = ["'self'", 'data:', 'blob:', 'https://market-assets.strapi.io']
const CSP_MEDIA_SRC_DEFAULTS = ["'self'", 'data:', 'blob:']

export const buildSecurityMiddleware = (env: EnvSource) => {
  const origin = uploadPublicOrigin(env)
  if (origin === undefined) return 'strapi::security'
  return {
    name: 'strapi::security',
    config: {
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'img-src': [...CSP_IMG_SRC_DEFAULTS, origin],
          'media-src': [...CSP_MEDIA_SRC_DEFAULTS, origin]
        }
      }
    }
  }
}
