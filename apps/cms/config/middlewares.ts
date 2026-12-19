import type { Core } from '@strapi/strapi'
import { buildBodyMiddleware, buildCorsMiddleware } from '../src/utils/hardening-config'
import { buildSecurityMiddleware } from '../src/utils/upload-config'

const config: Core.Config.Middlewares = [
  'strapi::logger',
  'strapi::errors',
  // Adds the R2 public domain to img-src / media-src when UPLOAD_PROVIDER=aws-s3, else the plain default.
  buildSecurityMiddleware(process.env),
  // Explicit origin list (Strapi's default is `*` with credentials).
  buildCorsMiddleware(process.env),
  // No `strapi::poweredBy`: the X-Powered-By header is never sent.
  'strapi::query',
  // Rejects an upload above the size limit before it fills the /tmp tmpfs (inside the container's memory limit).
  buildBodyMiddleware(),
  'strapi::session',
  'strapi::favicon',
  'strapi::public'
]

export default config
