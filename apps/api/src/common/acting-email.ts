import { adminCheckQuerySchema } from '@carplates/shared'

/**
 * The admin the Next console acts for, from its `x-acting-email` header, for the audit trail only (it grants nothing). Read **only
 * when the service token was valid** (`viaServiceToken`): without it the header is anyone's claim and is ignored. A missing,
 * repeated or malformed value is `null` (the caller then audits as `service-token`).
 */
export function readActingEmail(header: string | string[] | undefined, viaServiceToken: boolean): string | null {
  if (!viaServiceToken || typeof header !== 'string') return null
  const parsed = adminCheckQuerySchema.shape.email.safeParse(header)
  return parsed.success ? parsed.data : null
}
