import type { Core } from '@strapi/strapi'
import { buildSecurityMiddleware } from '../src/utils/upload-config'

const config: Core.Config.Middlewares = [
  'strapi::logger',
  'strapi::errors',
  // Adds the R2 public domain to img-src / media-src when UPLOAD_PROVIDER=aws-s3, else the plain default.
  buildSecurityMiddleware(process.env),
  'strapi::cors',
  'strapi::poweredBy',
  'strapi::query',
  'strapi::body',
  'strapi::session',
  'strapi::favicon',
  'strapi::public'
]

export default config
