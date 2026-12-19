import type { Core } from '@strapi/strapi'
import { ADMIN_SESSIONS, buildAdminFlags } from '../src/utils/hardening-config'

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Admin => ({
  auth: {
    secret: env('ADMIN_JWT_SECRET')!,
    // Short, explicit lifespans for a single owner (seconds; the defaults are 30 min access, 14 d idle and 30 d max refresh).
    sessions: { ...ADMIN_SESSIONS }
  },
  apiToken: {
    salt: env('API_TOKEN_SALT')!
  },
  transfer: {
    token: {
      salt: env('TRANSFER_TOKEN_SALT')!
    }
  },
  secrets: {
    encryptionKey: env('ENCRYPTION_KEY')!
  },
  // Off in production; in dev the FLAG_* variables still switch them (default on).
  flags: buildAdminFlags(process.env)
})

export default config
