import { z } from 'zod'

/** The only session fields the console reads (the raw Better Auth session never leaves `lib/session.ts`). */
export const sessionUserSchema = z.object({
  email: z.email(),
  name: z.string(),
  image: z.string().nullish()
})

export type SessionUser = z.infer<typeof sessionUserSchema>

/** `null` for no session or a user that fails the schema (treated as signed out). */
export function parseSessionUser(session: { user: unknown } | null): SessionUser | null {
  if (!session) return null
  const parsed = sessionUserSchema.safeParse(session.user)
  return parsed.success ? parsed.data : null
}
