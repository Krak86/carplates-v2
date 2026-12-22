import { z } from 'zod'

import type { AdminCheckResult } from '@/lib/admin-check'

/** What Better Auth's `user.validateUserInfo` hands over (a loose record), narrowed to what the gate needs. */
const candidateSchema = z.object({ email: z.email(), emailVerified: z.literal(true) })

export type AdmissionRefusal = { error: AdmissionErrorCode; errorDescription: string }

export const ADMISSION_ERRORS = {
  invalid_account: 'This Google account has no verified email.',
  not_admin: 'This Google account is not an admin of carsua.app.',
  check_unavailable: 'The admin check is unavailable. Try again in a moment.'
} as const

export type AdmissionErrorCode = keyof typeof ADMISSION_ERRORS

const isAdmissionError = (code: string): code is AdmissionErrorCode => Object.hasOwn(ADMISSION_ERRORS, code)

const refuse = (error: AdmissionErrorCode): AdmissionRefusal => ({ error, errorDescription: ADMISSION_ERRORS[error] })

/** `undefined` admits the user (Better Auth creates the session); a refusal means no session is ever created. */
export async function admitUser(
  user: unknown,
  check: (email: string) => Promise<AdminCheckResult>
): Promise<AdmissionRefusal | undefined> {
  const candidate = candidateSchema.safeParse(user)
  if (!candidate.success) return refuse('invalid_account')
  const result = await check(candidate.data.email)
  if (result === 'admin') return undefined
  return refuse(result === 'not-admin' ? 'not_admin' : 'check_unavailable')
}

/** Message for the `?error=` code the sign-in page receives; unknown codes get a generic line (never echo the query). */
export function signInErrorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined
  return isAdmissionError(code) ? ADMISSION_ERRORS[code] : 'Sign-in failed. Try again.'
}
