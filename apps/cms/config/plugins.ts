import type { Core } from '@strapi/strapi'
import { buildUploadProviderConfig } from '../src/utils/upload-config'

const allowedMediaTypes = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.*',
  'text/plain',
  'text/csv'
]

const deniedTypes = [
  'image/svg+xml',
  'application/vnd.microsoft.portable-executable',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-sh',
  'text/x-shellscript',
  'application/x-mach-binary'
]

const config = (): Core.Config.Plugin => ({
  'users-permissions': {
    config: {
      jwtManagement: 'refresh',
      sessions: {
        httpOnly: true
      }
    }
  },
  upload: {
    config: {
      // UPLOAD_PROVIDER=aws-s3 switches to Cloudflare R2 (prod); unset = Strapi's local provider (dev). Pure function, unit-tested.
      ...buildUploadProviderConfig(process.env),
      security: {
        allowedTypes: allowedMediaTypes,
        deniedTypes
      }
    }
  }
})

export default config
